/** Builds the text of a Bill Pay creation or submission row, so the row and Copy message use the same string. */
import getNonEmptyStringOnyxID from '@libs/getNonEmptyStringOnyxID';
import {temporaryGetDisplayNameOrDefault} from '@libs/PersonalDetailsUtils';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import {getBillPayHistoryParticipantSelector} from '@src/selectors/ReportAction';
import {isLinkedToBillSelector} from '@src/selectors/ReportNameValuePairs';
import type {PersonalDetails, Report} from '@src/types/onyx';

import type {OnyxEntry} from 'react-native-onyx';

import useLocalize from './useLocalize';
import useOnyx from './useOnyx';
import {usePersonalDetail} from './usePersonalDetails';

// The vendor owns the invoice, and bill intake submits it to the receiver. The receiver owns the bill, and Auth sends the
// invoice's owner as the bill's sender.
const billPayParticipantsSelector = (report: OnyxEntry<Report>) => {
    const isInvoice = report?.type === CONST.REPORT.TYPE.INVOICE;
    return {
        isBill: report?.type === CONST.REPORT.TYPE.BILL,
        isInvoice,
        senderAccountID: isInvoice ? report?.ownerAccountID : report?.billSenderAccountID,
        receiverAccountID: isInvoice ? report?.managerID : report?.ownerAccountID,
    };
};

/** Returns undefined when the action isn't a creation or submission on a bill or on an invoice linked to a bill. */
function useBillPayHistoryMessage(reportID: string | undefined, reportActionID: string | undefined): string | undefined {
    const {translate, formatPhoneNumber} = useLocalize();
    const [participants] = useOnyx(`${ONYXKEYS.COLLECTION.REPORT}${getNonEmptyStringOnyxID(reportID)}`, {selector: billPayParticipantsSelector});
    const [isInvoiceLinkedToBill = false] = useOnyx(`${ONYXKEYS.COLLECTION.REPORT_NAME_VALUE_PAIRS}${getNonEmptyStringOnyxID(participants?.isInvoice ? reportID : undefined)}`, {
        selector: isLinkedToBillSelector,
    });
    const isBillPayReport = !!participants?.isBill || (!!participants?.isInvoice && isInvoiceLinkedToBill);
    const [historyParticipant] = useOnyx(`${ONYXKEYS.COLLECTION.REPORT_ACTIONS}${getNonEmptyStringOnyxID(isBillPayReport ? reportID : undefined)}`, {
        selector: (reportActions) => (reportActionID ? getBillPayHistoryParticipantSelector(reportActions, reportActionID) : undefined),
    });
    const isCreatedAction = historyParticipant?.isCreatedAction;

    // The API can omit names and logins from personal details for the other company. The submission already includes both emails.
    const participantNameSelector = (personalDetails: PersonalDetails | undefined) =>
        temporaryGetDisplayNameOrDefault({
            passedPersonalDetails: personalDetails,
            defaultValue: formatPhoneNumber((isCreatedAction ? historyParticipant?.senderLogin : historyParticipant?.receiverLogin) ?? ''),
            translate,
            formatPhoneNumber,
        });
    const participantAccountID = isCreatedAction ? participants?.senderAccountID : (historyParticipant?.receiverAccountID ?? participants?.receiverAccountID);
    const [participant = ''] = usePersonalDetail(historyParticipant ? participantAccountID : undefined, participantNameSelector);

    if (!historyParticipant) {
        return undefined;
    }

    if (isCreatedAction) {
        return participants?.isInvoice ? translate('billPay.invoiceCreated', {sender: participant}) : translate('billPay.billCreated', {sender: participant});
    }

    return participants?.isInvoice ? translate('billPay.invoiceSubmitted', {receiver: participant}) : translate('billPay.billSubmitted', {receiver: participant});
}

export default useBillPayHistoryMessage;
