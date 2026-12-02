import {renderHook, waitFor} from '@testing-library/react-native';

import {LocaleContextProvider} from '@components/LocaleContextProvider';

import useBillPayHistoryMessage from '@hooks/useBillPayHistoryMessage';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import type {Report, ReportAction} from '@src/types/onyx';

import React from 'react';
import Onyx from 'react-native-onyx';

import waitForBatchedUpdates from '../../utils/waitForBatchedUpdates';

const RECEIVER_ACCOUNT_ID = 1;
const SENDER_ACCOUNT_ID = 321;
const CREATED_ACTION_ID = '100';
const SUBMITTED_ACTION_ID = '200';

function wrapper({children}: {children: React.ReactNode}) {
    return <LocaleContextProvider>{children}</LocaleContextProvider>;
}

function buildReport(type: string): Report {
    const isInvoice = type === CONST.REPORT.TYPE.INVOICE;
    return {
        reportID: '9876',
        type,
        ownerAccountID: isInvoice ? SENDER_ACCOUNT_ID : RECEIVER_ACCOUNT_ID,
        managerID: RECEIVER_ACCOUNT_ID,
        billSenderAccountID: isInvoice ? undefined : SENDER_ACCOUNT_ID,
    };
}

async function seed(report: Report, submittedActionName: typeof CONST.REPORT.ACTIONS.TYPE.SUBMITTED | typeof CONST.REPORT.ACTIONS.TYPE.SUBMITTED_AND_CLOSED, billID?: number) {
    const createdAction = {
        reportActionID: CREATED_ACTION_ID,
        actionName: CONST.REPORT.ACTIONS.TYPE.CREATED,
        created: '2025-07-12 08:03:17.653',
        message: [{type: 'TEXT', html: 'sender@sender.com created this bill on behalf of you', text: 'sender@sender.com created this bill on behalf of you'}],
    } as ReportAction;
    const submittedAction = {
        reportActionID: SUBMITTED_ACTION_ID,
        actionName: submittedActionName,
        created: '2025-07-12 08:03:18.653',
        submitterEmail: 'sender@sender.com',
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- Auth sends the receiver's email on originalMessage, which getOriginalMessage reads.
        originalMessage: {to: 'receiver@receiver.com'},
        message: [{type: 'TEXT', html: 'submitted', text: 'submitted'}],
    } as ReportAction;
    await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT}${report.reportID}`, report);
    if (billID) {
        await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT_NAME_VALUE_PAIRS}${report.reportID}`, {billID});
    }
    await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT_ACTIONS}${report.reportID}`, {[CREATED_ACTION_ID]: createdAction, [SUBMITTED_ACTION_ID]: submittedAction});
    await waitForBatchedUpdates();
}

describe('useBillPayHistoryMessage', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    afterEach(async () => {
        await Onyx.clear();
        await waitForBatchedUpdates();
    });

    it.each([
        [CONST.REPORT.TYPE.BILL, CONST.REPORT.ACTIONS.TYPE.SUBMITTED, CREATED_ACTION_ID, 'created this bill on behalf of Sender'],
        [CONST.REPORT.TYPE.BILL, CONST.REPORT.ACTIONS.TYPE.SUBMITTED, SUBMITTED_ACTION_ID, 'sent this bill to Receiver'],
        [CONST.REPORT.TYPE.BILL, CONST.REPORT.ACTIONS.TYPE.SUBMITTED_AND_CLOSED, SUBMITTED_ACTION_ID, 'sent this bill to Receiver'],
        [CONST.REPORT.TYPE.INVOICE, CONST.REPORT.ACTIONS.TYPE.SUBMITTED, CREATED_ACTION_ID, 'created this invoice on behalf of Sender'],
        [CONST.REPORT.TYPE.INVOICE, CONST.REPORT.ACTIONS.TYPE.SUBMITTED, SUBMITTED_ACTION_ID, 'sent this invoice to Receiver'],
        [CONST.REPORT.TYPE.INVOICE, CONST.REPORT.ACTIONS.TYPE.SUBMITTED_AND_CLOSED, SUBMITTED_ACTION_ID, 'sent this invoice to Receiver'],
    ] as const)('builds the %s row text for a %s history, action %s', async (type, submittedActionName, reportActionID, expected) => {
        // Given a bill, or an invoice linked to a bill, with named participants
        const report = buildReport(type);
        await seed(report, submittedActionName, type === CONST.REPORT.TYPE.INVOICE ? 9877 : undefined);
        await Onyx.merge(ONYXKEYS.PERSONAL_DETAILS_LIST, {
            [RECEIVER_ACCOUNT_ID]: {accountID: RECEIVER_ACCOUNT_ID, displayName: 'Receiver'},
            [SENDER_ACCOUNT_ID]: {accountID: SENDER_ACCOUNT_ID, displayName: 'Sender'},
        });
        await waitForBatchedUpdates();

        // When the row text is built for the history action
        const {result} = renderHook(() => useBillPayHistoryMessage(report.reportID, reportActionID), {wrapper});

        // Then it names the sender on creation and the receiver on submission, instead of the stored message
        await waitFor(() => expect(result.current).toBe(expected));
    });

    it('falls back to the emails on the submission when personal details omit the other company', async () => {
        // Given a bill whose participants have no personal details
        const report = buildReport(CONST.REPORT.TYPE.BILL);
        await seed(report, CONST.REPORT.ACTIONS.TYPE.SUBMITTED);

        // When the creation and submission row texts are built
        const {result: created} = renderHook(() => useBillPayHistoryMessage(report.reportID, CREATED_ACTION_ID), {wrapper});
        const {result: submitted} = renderHook(() => useBillPayHistoryMessage(report.reportID, SUBMITTED_ACTION_ID), {wrapper});

        // Then both use the emails saved on the submission, like the row does
        await waitFor(() => expect(created.current).toBe('created this bill on behalf of sender@sender.com'));
        await waitFor(() => expect(submitted.current).toBe('sent this bill to receiver@receiver.com'));
    });

    it.each([
        ['an invoice not linked to a bill', CONST.REPORT.TYPE.INVOICE],
        ['an expense report', CONST.REPORT.TYPE.EXPENSE],
    ])('returns undefined for %s', async (_, type) => {
        // Given a report that doesn't use Bill Pay history wording
        const report = buildReport(type);
        await seed(report, CONST.REPORT.ACTIONS.TYPE.SUBMITTED);

        // When the row text is requested for its submission
        const {result} = renderHook(() => useBillPayHistoryMessage(report.reportID, SUBMITTED_ACTION_ID), {wrapper});
        await waitForBatchedUpdates();

        // Then there is no Bill Pay text, so Copy message keeps its current behavior
        expect(result.current).toBeUndefined();
    });
});
