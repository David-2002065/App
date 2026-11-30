import {SIDE_EFFECT_REQUEST_COMMANDS} from '@libs/API/types';

import {subscribeToUserEvents} from '@userActions/User';

import CONST from '@src/CONST';
import * as OnyxUpdates from '@src/libs/actions/OnyxUpdates';
import {flushQueue, queueOnyxUpdates} from '@src/libs/actions/QueuedOnyxUpdates';
import ONYXKEYS from '@src/ONYXKEYS';

import Onyx from 'react-native-onyx';
import {formatPhoneNumber} from 'tests/utils/TestHelper';

import getOnyxValue from '../utils/getOnyxValue';
import PusherHelper from '../utils/PusherHelper';
import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';

const mockGetPersistedRequestsLength = jest.fn(() => 0);

jest.mock('@libs/actions/PersistedRequests', () => ({
    ...jest.requireActual<Record<string, unknown>>('@libs/actions/PersistedRequests'),
    getLength: () => mockGetPersistedRequestsLength(),
}));

jest.mock('@libs/ActiveClientManager', () => ({
    ...jest.requireActual<Record<string, unknown>>('@libs/ActiveClientManager'),
    isClientTheLeader: () => true,
}));

const TRANSACTION_KEY = `${ONYXKEYS.COLLECTION.TRANSACTION}1` as const;
const OLD_REPORT_ID = '100';
const NEW_REPORT_ID = '200';

// The server sends its clear without a key, but the update type needs one
const serverClear = {onyxMethod: Onyx.METHOD.CLEAR, key: ONYXKEYS.SESSION} as const;

// The rule's edit was built on the server before the move, so it still has the expense on the old report
const staleRuleEdit = [{onyxMethod: Onyx.METHOD.MERGE, key: TRANSACTION_KEY, value: {reportID: OLD_REPORT_ID, comment: {comment: 'rule desc'}}}];

describe('Server updates that arrive while a write is still queued', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        mockGetPersistedRequestsLength.mockReturnValue(0);
        await flushQueue();
        await Onyx.clear();
        await Onyx.merge(ONYXKEYS.SESSION, {accountID: 1, email: 'test@example.com'});
        // The optimistic move has already put the expense on the new report
        await Onyx.merge(TRANSACTION_KEY, {transactionID: '1', reportID: NEW_REPORT_ID});
        await waitForBatchedUpdates();
        PusherHelper.setup();
        subscribeToUserEvents(1, 'test@example.com', () => undefined, formatPhoneNumber, undefined);
    });

    afterEach(() => PusherHelper.teardown());

    it('holds a pushed update until the queued write is flushed', async () => {
        // Given the move is still queued
        mockGetPersistedRequestsLength.mockReturnValue(1);

        // When the rule's edit arrives over Pusher
        PusherHelper.emitOnyxUpdate(staleRuleEdit);
        await waitForBatchedUpdates();

        // Then the optimistic move stays on screen
        expect((await getOnyxValue(TRANSACTION_KEY))?.reportID).toBe(NEW_REPORT_ID);

        // When the move's response is staged and the queue flushes
        mockGetPersistedRequestsLength.mockReturnValue(0);
        await queueOnyxUpdates([{onyxMethod: Onyx.METHOD.MERGE, key: TRANSACTION_KEY, value: {reportID: NEW_REPORT_ID}}]);
        await flushQueue();
        await waitForBatchedUpdates();

        // Then both land in arrival order: the rule's description stays and the move wins
        const transaction = await getOnyxValue(TRANSACTION_KEY);
        expect(transaction?.reportID).toBe(NEW_REPORT_ID);
        expect(transaction?.comment?.comment).toBe('rule desc');
    });

    it('applies a pushed update right away when no write is queued', async () => {
        // Given nothing is queued

        // When an update arrives over Pusher
        PusherHelper.emitOnyxUpdate(staleRuleEdit);
        await waitForBatchedUpdates();

        // Then it is written at once, as before
        expect((await getOnyxValue(TRANSACTION_KEY))?.reportID).toBe(OLD_REPORT_ID);
    });

    it('holds a catch-up response until the queued write is flushed, even when nothing is staged yet', async () => {
        // Given the move is still queued and no write response is staged (the first response was deferred behind a gap)
        mockGetPersistedRequestsLength.mockReturnValue(1);
        await Onyx.merge(ONYXKEYS.ONYX_UPDATES_LAST_UPDATE_ID_APPLIED_TO_CLIENT, 10);
        await waitForBatchedUpdates();

        // When the catch-up for the gap brings the rule's edit
        await OnyxUpdates.apply({
            type: CONST.ONYX_UPDATE_TYPES.HTTPS,
            previousUpdateID: 10,
            lastUpdateID: 20,
            request: {command: SIDE_EFFECT_REQUEST_COMMANDS.GET_MISSING_ONYX_MESSAGES, data: {updateIDFrom: 10, updateIDTo: 20}},
            response: {jsonCode: 200, onyxData: staleRuleEdit},
        });
        await waitForBatchedUpdates();

        // Then the optimistic move stays on screen and the gap isn't reported again
        expect((await getOnyxValue(TRANSACTION_KEY))?.reportID).toBe(NEW_REPORT_ID);
        expect(OnyxUpdates.doesClientNeedToBeUpdated({previousUpdateID: 20})).toBe(false);

        // When the move's response is staged and the queue flushes
        mockGetPersistedRequestsLength.mockReturnValue(0);
        await queueOnyxUpdates([{onyxMethod: Onyx.METHOD.MERGE, key: TRANSACTION_KEY, value: {reportID: NEW_REPORT_ID}}]);
        await flushQueue();
        await waitForBatchedUpdates();

        // Then the move wins and the watermark ends on the catch-up
        expect((await getOnyxValue(TRANSACTION_KEY))?.reportID).toBe(NEW_REPORT_ID);
        expect(await getOnyxValue(ONYXKEYS.ONYX_UPDATES_LAST_UPDATE_ID_APPLIED_TO_CLIENT)).toBe(20);
    });

    it('applies a pushed server clear right away even when a write is queued', async () => {
        // Given the move is still queued
        mockGetPersistedRequestsLength.mockReturnValue(1);

        // When the server clears Onyx over Pusher
        PusherHelper.emitOnyxUpdate([serverClear]);
        await waitForBatchedUpdates();

        // Then the clear isn't held behind the write, the data is gone at once
        expect(await getOnyxValue(TRANSACTION_KEY)).toBeUndefined();
    });

    it('applies a catch-up with a server clear right away even when a write is queued', async () => {
        // Given the move is still queued and nothing is staged
        mockGetPersistedRequestsLength.mockReturnValue(1);
        await Onyx.merge(ONYXKEYS.ONYX_UPDATES_LAST_UPDATE_ID_APPLIED_TO_CLIENT, 10);
        await waitForBatchedUpdates();

        // When the catch-up carries a server clear
        await OnyxUpdates.apply({
            type: CONST.ONYX_UPDATE_TYPES.HTTPS,
            previousUpdateID: 10,
            lastUpdateID: 20,
            request: {command: SIDE_EFFECT_REQUEST_COMMANDS.GET_MISSING_ONYX_MESSAGES, data: {updateIDFrom: 10, updateIDTo: 20}},
            response: {jsonCode: 200, onyxData: [serverClear]},
        });
        await waitForBatchedUpdates();

        // Then it applies at once, as it does on main
        expect(await getOnyxValue(TRANSACTION_KEY)).toBeUndefined();
    });

    it('drops a held push when a server clear arrives before the flush', async () => {
        // Given the move is still queued and the rule's edit is held behind it
        mockGetPersistedRequestsLength.mockReturnValue(1);
        PusherHelper.emitOnyxUpdate(staleRuleEdit);
        await waitForBatchedUpdates();

        // When the server clears Onyx and the queue flushes afterwards
        PusherHelper.emitOnyxUpdate([serverClear]);
        await waitForBatchedUpdates();
        mockGetPersistedRequestsLength.mockReturnValue(0);
        await flushQueue();
        await waitForBatchedUpdates();

        // Then the held data from before the clear isn't written back
        expect(await getOnyxValue(TRANSACTION_KEY)).toBeUndefined();
    });

    it('drops a held catch-up when a catch-up with a server clear arrives before the flush', async () => {
        // Given the move is still queued and a catch-up with the rule's edit is held behind it
        mockGetPersistedRequestsLength.mockReturnValue(1);
        await Onyx.merge(ONYXKEYS.ONYX_UPDATES_LAST_UPDATE_ID_APPLIED_TO_CLIENT, 10);
        await waitForBatchedUpdates();
        await OnyxUpdates.apply({
            type: CONST.ONYX_UPDATE_TYPES.HTTPS,
            previousUpdateID: 10,
            lastUpdateID: 20,
            request: {command: SIDE_EFFECT_REQUEST_COMMANDS.GET_MISSING_ONYX_MESSAGES, data: {updateIDFrom: 10, updateIDTo: 20}},
            response: {jsonCode: 200, onyxData: staleRuleEdit},
        });
        await waitForBatchedUpdates();

        // When a later catch-up carries a server clear and the queue flushes afterwards
        await OnyxUpdates.apply({
            type: CONST.ONYX_UPDATE_TYPES.HTTPS,
            previousUpdateID: 20,
            lastUpdateID: 30,
            request: {command: SIDE_EFFECT_REQUEST_COMMANDS.GET_MISSING_ONYX_MESSAGES, data: {updateIDFrom: 20, updateIDTo: 30}},
            response: {jsonCode: 200, onyxData: [serverClear]},
        });
        await waitForBatchedUpdates();
        mockGetPersistedRequestsLength.mockReturnValue(0);
        await flushQueue();
        await waitForBatchedUpdates();

        // Then the held data from before the clear isn't written back
        expect(await getOnyxValue(TRANSACTION_KEY)).toBeUndefined();
    });
});
