/** Bills and their invoices name the vendor and receiver rather than describing an expense report submission. */
import useBillPayHistoryMessage from '@hooks/useBillPayHistoryMessage';

import ReportActionItemBasicMessage from '@pages/inbox/report/ReportActionItemBasicMessage';

import React from 'react';

type BillPayHistoryContentProps = {
    reportID: string | undefined;
    reportActionID: string;
};

function BillPayHistoryContent({reportID, reportActionID}: BillPayHistoryContentProps) {
    const message = useBillPayHistoryMessage(reportID, reportActionID);

    return <ReportActionItemBasicMessage message={message ?? ''} />;
}

export default BillPayHistoryContent;
