// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ProgramEscrowTest} from "./ProgramEscrow.t.sol";
import {ProgramEscrow} from "../src/ProgramEscrow.sol";
import {ProgramEscrowV2} from "../src/ProgramEscrowV2.sol";
import {euint128, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ICleartextErrors} from "@fhevm/forge/ICleartextErrors.sol";

/// Run the original end-to-end settlement suite against V2 through the frozen V1 interface.
contract ProgramEscrowV2Test is ProgramEscrowTest {
    function _program() internal override returns (ProgramEscrow instance) {
        vm.startPrank(owner);
        instance = ProgramEscrow(
            address(new ProgramEscrowV2(address(token), triager, 100 * UNIT, WINDOW, keccak256("policy v1")))
        );
        token.setOperator(address(instance), uint48(block.timestamp + 1 hours));
        vm.stopPrank();
    }

    function v2() internal view returns (ProgramEscrowV2) {
        return ProgramEscrowV2(address(escrow));
    }

    function test_PartialPayoutRequiresReconciliation() public override {
        _reserveFirst();
        _closeAndRefund();
        _partial(UNIT);
        _partial(0);
        _partial(9 * UNIT);
        _assertBalances(160 * UNIT, 10 * UNIT);
        assertEq(decrypt(escrow.awardTransferred(A), address(escrow), "researcher"), 10 * UNIT);
        _claim(A);
        _assertBalances(160 * UNIT, 40 * UNIT);
        assertEq(decrypt(escrow.awardTransferred(A), address(escrow), "researcher"), 40 * UNIT);
        vm.expectRevert(ProgramEscrow.InvalidAward.selector);
        vm.prank(researcher);
        escrow.claim(A);
    }

    function _partial(uint64 amount) internal {
        token.limitNextTransfer(amount);
        vm.prank(researcher);
        escrow.claim(A);
        _finalize(escrow, PARTIAL);
        assertTrue(escrow.statusOf(A) == ProgramEscrow.Status.Reconcile);
        vm.expectRevert(ProgramEscrow.InvalidAward.selector);
        vm.prank(researcher);
        v2().recordReputation(A);
    }

    function _claim(bytes32 id) internal {
        vm.prank(researcher);
        escrow.claim(id);
        _finalize(escrow, SUCCESS);
        assertTrue(escrow.statusOf(id) == ProgramEscrow.Status.Paid);
    }

    function test_TriagerCannotAuthorizeThemselvesAfterRotation() public {
        _open();
        uint256 deadline = block.timestamp + 1 days;
        bytes memory sig = _consent(A, 1, deadline);
        vm.prank(owner);
        v2().nominateTriager(researcher);
        vm.prank(researcher);
        v2().acceptTriage();
        vm.expectRevert(ProgramEscrow.InvalidConsent.selector);
        vm.prank(researcher);
        escrow.authorizeAward(A, researcher, 1, deadline, sig);
    }

    function test_NoReusedInputAfterFinalization() public {
        (externalEuint64 input, bytes memory proof) = encryptUint64(UNIT, address(escrow), owner);
        vm.prank(owner);
        escrow.fund(input, proof);
        _finalize(escrow, SUCCESS);
        vm.expectRevert(ProgramEscrow.InvalidInput.selector);
        vm.prank(owner);
        escrow.fund(input, proof);
        _assertAvailable(UNIT);
    }

    function test_NominationAndAcceptanceInvalidateOldTriager() public {
        _open();
        vm.expectRevert(ProgramEscrow.Unauthorized.selector);
        vm.prank(triager);
        v2().nominateTriager(outsider);
        vm.expectRevert(ProgramEscrow.InvalidConfig.selector);
        vm.prank(owner);
        v2().nominateTriager(owner);
        vm.prank(owner);
        v2().nominateTriager(outsider);
        assertEq(v2().nominatedTriager(), outsider);
        _authorize(A, 1);
        vm.expectRevert(ProgramEscrow.Unauthorized.selector);
        vm.prank(triager);
        v2().acceptTriage();
        vm.prank(owner);
        v2().nominateTriager(address(0));
        vm.expectRevert(ProgramEscrow.Unauthorized.selector);
        vm.prank(outsider);
        v2().acceptTriage();
        vm.prank(owner);
        v2().nominateTriager(outsider);
        vm.prank(outsider);
        v2().acceptTriage();
        assertEq(v2().triager(), outsider);
        assertEq(v2().nominatedTriager(), address(0));
        assertEq(v2().initialTriager(), triager);
        assertEq(v2().triagerEpoch(), 2);
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _consent(B, 2, deadline);
        vm.expectRevert(ProgramEscrow.Unauthorized.selector);
        vm.prank(triager);
        escrow.authorizeAward(B, researcher, 2, deadline, sig);
        vm.prank(outsider);
        escrow.authorizeAward(B, researcher, 2, deadline, sig);
        _reserve(A, 10 * UNIT);
        _finalize(escrow, SUCCESS);
        _claim(A);
    }

    function readReputation(euint128 handle, string calldata label) external returns (uint128) {
        return decrypt(handle, address(escrow), label);
    }

    function test_ReputationIsOptInPaidOnceAndOnlyRecipientReadable() public {
        _reserveFirst();
        vm.expectRevert(ProgramEscrow.InvalidAward.selector);
        vm.prank(researcher);
        v2().recordReputation(A);
        _claim(A);
        assertEq(euint128.unwrap(v2().reputation(researcher)), bytes32(0));
        vm.expectRevert(ProgramEscrow.Unauthorized.selector);
        vm.prank(owner);
        v2().recordReputation(A);
        vm.prank(researcher);
        v2().recordReputation(A);
        assertTrue(v2().reputationRecorded(A));
        assertEq(decrypt(v2().reputation(researcher), address(escrow), "researcher"), 40 * UNIT);
        vm.expectRevert(ProgramEscrow.InvalidAward.selector);
        vm.prank(researcher);
        v2().recordReputation(A);
        _authorize(B, 2);
        _reserve(B, 12 * UNIT);
        _finalize(escrow, SUCCESS);
        _claim(B);
        _closeAndRefund();
        vm.prank(researcher);
        v2().recordReputation(B);
        euint128 total = v2().reputation(researcher);
        assertEq(decrypt(total, address(escrow), "researcher"), 52 * UNIT);
        bytes4 denied = ICleartextErrors.CleartextErrorUserNotAuthorizedForDecrypt.selector;
        vm.expectRevert(abi.encodeWithSelector(denied, euint128.unwrap(total), owner));
        this.readReputation(total, "owner");
        vm.expectRevert(abi.encodeWithSelector(denied, euint128.unwrap(total), triager));
        this.readReputation(total, "triager");
    }
}
