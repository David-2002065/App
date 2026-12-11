/** Bill intake records creation and submission under the vendor or receiver rather than the person who created the bill. */
import type {LocalizedTranslate} from '@components/LocaleContextProvider';

import CONST from '@src/CONST';
import type {Report, ReportAction} from '@src/types/onyx';

import type {OnyxEntry} from 'react-native-onyx';

import {isBillReport} from './BillUtils';

function isBillPayReport(report: OnyxEntry<Report>, isInvoiceLinkedToBill: boolean): boolean {
    return isBillReport(report) || (report?.type === CONST.REPORT.TYPE.INVOICE && isInvoiceLinkedToBill);
}

function isBillPayHistoryAction(action: OnyxEntry<ReportAction>, report: OnyxEntry<Report>, isInvoiceLinkedToBill: boolean): boolean {
    if (
        action?.actionName !== CONST.REPORT.ACTIONS.TYPE.CREATED &&
        action?.actionName !== CONST.REPORT.ACTIONS.TYPE.SUBMITTED &&
        action?.actionName !== CONST.REPORT.ACTIONS.TYPE.SUBMITTED_AND_CLOSED
    ) {
        return false;
    }
    return isBillPayReport(report, isInvoiceLinkedToBill);
}

// Bill Pay history replaces the stored creation and submission actors.
// Keep separate actor headers for these actions and the actions immediately before and after them.
function shouldKeepBillPayActorHeader(action: OnyxEntry<ReportAction>, previousAction: OnyxEntry<ReportAction>, report: OnyxEntry<Report>, isInvoiceLinkedToBill: boolean): boolean {
    return isBillPayHistoryAction(action, report, isInvoiceLinkedToBill) || isBillPayHistoryAction(previousAction, report, isInvoiceLinkedToBill);
}

// The stored text is written for the account bill intake saved it under, so build it from the sender and receiver
function getBillPayHistoryMessage(translate: LocalizedTranslate, isInvoice: boolean, isCreatedAction: boolean, participant: string): string {
    if (isCreatedAction) {
        return isInvoice ? translate('billPay.invoiceCreated', {sender: participant}) : translate('billPay.billCreated', {sender: participant});
    }
    return isInvoice ? translate('billPay.invoiceSubmitted', {receiver: participant}) : translate('billPay.billSubmitted', {receiver: participant});
}

export {getBillPayHistoryMessage, isBillPayHistoryAction, isBillPayReport, shouldKeepBillPayActorHeader};
