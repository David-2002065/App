import {renderHook} from '@testing-library/react-native';

import useBackfillWhenNoVisibleActions from '@hooks/useBackfillWhenNoVisibleActions';

type Params = Parameters<typeof useBackfillWhenNoVisibleActions>[0];

/** The stuck state from https://github.com/Expensify/App/issues/97574: a page of only deleted actions, older pages still fetchable. */
function getStuckParams(overrides: Partial<Params> = {}): Params {
    return {
        reportID: 'report1',
        isMissingReportActions: true,
        hasOlderActions: true,
        hasNewerActions: false,
        isOffline: false,
        isReportLoadPending: false,
        isLoadingOlderReportActions: false,
        hasLoadingOlderReportActionsError: false,
        oldestReportActionID: 'action31',
        loadOlderChats: jest.fn(),
        isLoadingNewerReportActions: false,
        hasLoadingNewerReportActionsError: false,
        newestReportActionID: 'action1',
        loadNewerChats: jest.fn(),
        ...overrides,
    };
}

describe('useBackfillWhenNoVisibleActions', () => {
    it('loads older chats when the chain has no visible actions but older pages are fetchable', () => {
        const params = getStuckParams();

        renderHook(() => useBackfillWhenNoVisibleActions(params));

        expect(params.loadOlderChats).toHaveBeenCalledTimes(1);
    });

    it('does not fire again while the oldest action is unchanged', () => {
        const params = getStuckParams();

        const {rerender} = renderHook(() => useBackfillWhenNoVisibleActions(params));
        rerender({});
        rerender({});

        expect(params.loadOlderChats).toHaveBeenCalledTimes(1);
    });

    it('fires again once the response advances the oldest action', () => {
        const loadOlderChats = jest.fn();
        let params = getStuckParams({loadOlderChats});

        const {rerender} = renderHook(() => useBackfillWhenNoVisibleActions(params));
        params = getStuckParams({loadOlderChats, oldestReportActionID: 'action62'});
        rerender({});

        expect(loadOlderChats).toHaveBeenCalledTimes(2);
    });

    it('re-arms for a different report', () => {
        const loadOlderChats = jest.fn();
        let params = getStuckParams({loadOlderChats});

        const {rerender} = renderHook(() => useBackfillWhenNoVisibleActions(params));
        params = getStuckParams({loadOlderChats, reportID: 'report2'});
        rerender({});

        expect(loadOlderChats).toHaveBeenCalledTimes(2);
    });

    it('retries the same cursor once after a failed request, so one transient failure does not strand the report', () => {
        const loadOlderChats = jest.fn();
        let params = getStuckParams({loadOlderChats});

        const {rerender} = renderHook(() => useBackfillWhenNoVisibleActions(params));
        // The request failed: getOlderActions burned the cursor without advancing it.
        params = getStuckParams({loadOlderChats, hasLoadingOlderReportActionsError: true});
        rerender({});

        expect(loadOlderChats).toHaveBeenCalledTimes(2);
    });

    it('gives up after the retry fails, rather than spinning on a request that keeps failing', () => {
        const loadOlderChats = jest.fn();
        let params = getStuckParams({loadOlderChats});

        const {rerender} = renderHook(() => useBackfillWhenNoVisibleActions(params));
        params = getStuckParams({loadOlderChats, hasLoadingOlderReportActionsError: true});
        rerender({});
        rerender({});
        rerender({});

        expect(loadOlderChats).toHaveBeenCalledTimes(2);
    });

    it('allows a fresh cursor its own retry once the chain advances', () => {
        const loadOlderChats = jest.fn();
        let params = getStuckParams({loadOlderChats, hasLoadingOlderReportActionsError: true});

        const {rerender} = renderHook(() => useBackfillWhenNoVisibleActions(params));
        params = getStuckParams({loadOlderChats, oldestReportActionID: 'action62', hasLoadingOlderReportActionsError: true});
        rerender({});

        expect(loadOlderChats).toHaveBeenCalledTimes(2);
    });

    it.each([
        ['visible actions are present', {isMissingReportActions: false}],
        ['there are no older actions to fetch', {hasOlderActions: false}],
        ['the chain sits in the middle of the history, so the visible actions are on the newer side', {hasNewerActions: true}],
        ['offline', {isOffline: true}],
        ['an OpenReport request is still pending', {isReportLoadPending: true}],
        ['an older-actions request is already in flight', {isLoadingOlderReportActions: true}],
        ['there is no action to use as a cursor', {oldestReportActionID: undefined}],
    ])('does not load older chats when %s', (_case, overrides: Partial<Params>) => {
        const params = getStuckParams(overrides);

        renderHook(() => useBackfillWhenNoVisibleActions(params));

        expect(params.loadOlderChats).not.toHaveBeenCalled();
    });

    describe('middle chain', () => {
        /** The stuck state from https://github.com/Expensify/App/issues/109696: an unread chat opened on a page of only invisible actions, newer pages still fetchable. */
        function getMiddleChainParams(overrides: Partial<Params> = {}): Params {
            return getStuckParams({hasNewerActions: true, newestReportActionID: 'action54', ...overrides});
        }

        it('loads newer chats instead of older ones', () => {
            // Given a middle chain with no visible actions
            const params = getMiddleChainParams();

            // When the hook runs
            renderHook(() => useBackfillWhenNoVisibleActions(params));

            // Then it walks towards the newer side, where the content is
            expect(params.loadNewerChats).toHaveBeenCalledTimes(1);
            expect(params.loadOlderChats).not.toHaveBeenCalled();
        });

        it('fires again only once the response advances the newest fetched action', () => {
            // Given a middle chain that was already requested from its newest fetched action
            const loadNewerChats = jest.fn();
            let params = getMiddleChainParams({loadNewerChats});
            const {rerender} = renderHook(() => useBackfillWhenNoVisibleActions(params));

            // When the page renders again before the cursor moves, as the page and the cursor are separate Onyx keys
            rerender({});

            // Then the stale cursor isn't sent again
            expect(loadNewerChats).toHaveBeenCalledTimes(1);

            // When the response advances the cursor and the chain is still empty
            params = getMiddleChainParams({loadNewerChats, newestReportActionID: 'action104'});
            rerender({});

            // Then the next newer page is requested
            expect(loadNewerChats).toHaveBeenCalledTimes(2);
        });

        it('retries the same cursor once after a failed request, then gives up', () => {
            // Given a newer request that keeps failing
            const loadNewerChats = jest.fn();
            let params = getMiddleChainParams({loadNewerChats});
            const {rerender} = renderHook(() => useBackfillWhenNoVisibleActions(params));
            params = getMiddleChainParams({loadNewerChats, hasLoadingNewerReportActionsError: true});

            // When the hook runs again several times
            rerender({});
            rerender({});
            rerender({});

            // Then one transient failure doesn't strand the report, but a persistent one can't spin
            expect(loadNewerChats).toHaveBeenCalledTimes(2);
        });

        it.each([
            ['visible actions are present', {isMissingReportActions: false}],
            ['offline', {isOffline: true}],
            ['an OpenReport request is still pending', {isReportLoadPending: true}],
            ['a newer-actions request is already in flight', {isLoadingNewerReportActions: true}],
            ['there is no action to use as a cursor', {newestReportActionID: undefined}],
        ])('does not load newer chats when %s', (_case, overrides: Partial<Params>) => {
            // Given a middle chain that shouldn't be walked right now
            const params = getMiddleChainParams(overrides);

            // When the hook runs
            renderHook(() => useBackfillWhenNoVisibleActions(params));

            // Then no page is requested in either direction
            expect(params.loadNewerChats).not.toHaveBeenCalled();
            expect(params.loadOlderChats).not.toHaveBeenCalled();
        });
    });
});
