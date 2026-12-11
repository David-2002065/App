import {useEffect, useRef} from 'react';

type UseBackfillWhenNoVisibleActionsParams = {
    /** The id of the current report */
    reportID: string;

    /** Whether the paginated chain currently yields no visible actions */
    isMissingReportActions: boolean;

    /** If the report has older actions to load */
    hasOlderActions: boolean;

    /** If the report has newer actions to load */
    hasNewerActions: boolean;

    /** Whether the device is offline */
    isOffline: boolean;

    /** Whether the initial OpenReport call is still in flight. Must come from the request queue (`useIsReportLoadPending`) */
    isReportLoadPending: boolean;

    /** Whether a GetOlderActions call is already in flight */
    isLoadingOlderReportActions: boolean | undefined;

    /** Whether the last GetOlderActions call failed */
    hasLoadingOlderReportActionsError: boolean | undefined;

    /** The oldest action of the current report, i.e. the cursor `loadOlderChats` sends */
    oldestReportActionID: string | undefined;

    /** Fetches the page of actions older than the current chain */
    loadOlderChats: (force?: boolean) => void;

    /** Whether a GetNewerActions call is already in flight */
    isLoadingNewerReportActions: boolean | undefined;

    /** Whether the last GetNewerActions call failed */
    hasLoadingNewerReportActionsError: boolean | undefined;

    /** The newest fetched action of the current report, i.e. the cursor `loadNewerChats` sends */
    newestReportActionID: string | undefined;

    /** Fetches the page of actions newer than the current chain */
    loadNewerChats: (force?: boolean) => void;
};

type CursorState = {
    /** The cursor of the last request sent in this direction */
    lastRequestedCursor?: string;

    /** The cursor that already used its retry after a failed request */
    retriedCursor?: string;
};

/**
 * Decides whether to request the cursor now. A failed request consumes the cursor without advancing it,
 * so each cursor gets a single retry and a request that keeps failing can't spin. If the cursor hasn't
 * advanced since the last call, the server has no more actions in that direction.
 */
function getNextCursorState(cursor: string | undefined, isLoading: boolean | undefined, hasError: boolean | undefined, state: CursorState) {
    const shouldRetry = !!hasError && !!cursor && state.retriedCursor !== cursor;
    const lastRequestedCursor = shouldRetry ? undefined : state.lastRequestedCursor;
    const retriedCursor = shouldRetry ? cursor : state.retriedCursor;

    if (isLoading || !cursor || lastRequestedCursor === cursor) {
        return {shouldRequest: false, state: {lastRequestedCursor, retriedCursor}};
    }

    return {shouldRequest: true, state: {lastRequestedCursor: cursor, retriedCursor}};
}

/**
 * Loads more chats in a report whose current chain contains no visible actions.
 *
 * The backend prioritizes IOU actions in OpenReport, so a report can come back with a page made up
 * entirely of invisible actions (e.g. a self DM whose imported card expenses were all deleted), while
 * the visible messages sit on an older page. That chain renders as empty, which keeps the skeleton up
 * in place of the list — and the list is what owns pagination, so nothing is left to fetch the page
 * that would end the skeleton. This walks backwards from the chain's oldest action until visible
 * actions come into view. See https://github.com/Expensify/App/issues/97574.
 *
 * An unread report opens on the page that starts at its oldest unread action, so when hundreds of unread actions
 * begin with a page of invisible ones, that middle chain is empty too. Its content is on the newer side, so it
 * walks forwards instead. See https://github.com/Expensify/App/issues/109696.
 */
function useBackfillWhenNoVisibleActions({
    reportID,
    isMissingReportActions,
    hasOlderActions,
    hasNewerActions,
    isOffline,
    isReportLoadPending,
    isLoadingOlderReportActions,
    hasLoadingOlderReportActionsError,
    oldestReportActionID,
    loadOlderChats,
    isLoadingNewerReportActions,
    hasLoadingNewerReportActionsError,
    newestReportActionID,
    loadNewerChats,
}: UseBackfillWhenNoVisibleActionsParams) {
    const olderCursorStateRef = useRef<CursorState>({});
    const newerCursorStateRef = useRef<CursorState>({});
    const previousReportIDRef = useRef(reportID);

    useEffect(() => {
        if (previousReportIDRef.current !== reportID) {
            previousReportIDRef.current = reportID;
            olderCursorStateRef.current = {};
            newerCursorStateRef.current = {};
        }

        if (!isMissingReportActions || isOffline || isReportLoadPending) {
            return;
        }

        // Walking backwards from the middle could page through everything older while the visible actions sit on the newer side
        if (hasNewerActions) {
            const next = getNextCursorState(newestReportActionID, isLoadingNewerReportActions, hasLoadingNewerReportActionsError, newerCursorStateRef.current);
            newerCursorStateRef.current = next.state;
            if (next.shouldRequest) {
                loadNewerChats(false);
            }
            return;
        }

        if (!hasOlderActions) {
            return;
        }

        const next = getNextCursorState(oldestReportActionID, isLoadingOlderReportActions, hasLoadingOlderReportActionsError, olderCursorStateRef.current);
        olderCursorStateRef.current = next.state;
        if (next.shouldRequest) {
            loadOlderChats(false);
        }
    }, [
        reportID,
        isMissingReportActions,
        hasOlderActions,
        hasNewerActions,
        isOffline,
        isReportLoadPending,
        isLoadingOlderReportActions,
        hasLoadingOlderReportActionsError,
        oldestReportActionID,
        loadOlderChats,
        isLoadingNewerReportActions,
        hasLoadingNewerReportActionsError,
        newestReportActionID,
        loadNewerChats,
    ]);
}

export default useBackfillWhenNoVisibleActions;
