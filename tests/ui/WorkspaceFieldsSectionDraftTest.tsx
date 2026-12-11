import {fireEvent, render, screen} from '@testing-library/react-native';

import Navigation from '@libs/Navigation/Navigation';

import WorkspaceFieldsSection from '@pages/workspace/fields/WorkspaceFieldsSection';

import {discardCreateReportFieldsForm} from '@userActions/Policy/ReportField';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import ROUTES from '@src/ROUTES';
import type {WorkspaceReportFieldForm} from '@src/types/form/WorkspaceReportFieldForm';

import React from 'react';
import Onyx from 'react-native-onyx';

import createRandomPolicy from '../utils/collections/policies';
import getOnyxValue from '../utils/getOnyxValue';
import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';

jest.mock(
    '@components/OfflineWithFeedback',
    () =>
        ({children}: {children: React.ReactNode}) =>
            children,
);
jest.mock(
    '@components/Section',
    () =>
        ({children}: {children: React.ReactNode}) =>
            children,
);
// A host Text stands in for the row, so the test can press Add field without the menu item providers
jest.mock(
    '@components/MenuItem/presets/MenuItemSectionRoot',
    () =>
        ({onPress}: {onPress: () => void}) =>
            jest.requireActual<typeof React>('react').createElement('Text', {onPress}, 'addField'),
);
jest.mock(
    '@pages/workspace/workflows/ToggleSettingsOptionRow',
    () =>
        ({subMenuItems}: {subMenuItems: React.ReactNode}) =>
            subMenuItems,
);
jest.mock('@pages/workspace/accounting/utils', () => ({getCurrentAccountingIntegrationName: () => undefined}));
jest.mock('@shopify/flash-list', () => ({FlashList: () => null}));

jest.mock('@hooks/useLocalize', () => jest.fn(() => ({translate: (key: string) => key, localeCompare: (a: string, b: string) => a.localeCompare(b)})));
jest.mock('@hooks/useThemeStyles', () => jest.fn(() => new Proxy({}, {get: () => ({})})));
jest.mock('@hooks/useLayoutSpacing', () => jest.fn(() => ({})));
jest.mock('@hooks/useLazyAsset', () => ({useMemoizedLazyExpensifyIcons: () => ({})}));
jest.mock('@hooks/useConfirmModal', () => jest.fn(() => ({showConfirmModal: jest.fn()})));
jest.mock('@hooks/useNetwork', () => jest.fn(() => ({isOffline: false})));
jest.mock('@hooks/usePolicyFeatureWriteAccess', () => jest.fn(() => ({canWrite: true, withReadOnlyFallback: (callback: () => void) => callback})));

jest.mock('@libs/Navigation/Navigation', () => ({navigate: jest.fn()}));

const POLICY_ID = 'POLICY_1';
const CREATE_ROUTE = ROUTES.WORKSPACE_CREATE_REPORT_FIELD.getRoute(POLICY_ID);

const policy = {...createRandomPolicy(1), id: POLICY_ID, role: CONST.POLICY.ROLE.ADMIN, type: CONST.POLICY.TYPE.CORPORATE};

const unfinishedDraft: WorkspaceReportFieldForm = {
    name: 'Department',
    type: CONST.REPORT_FIELD_TYPES.LIST,
    initialValue: '',
    listValues: ['Sales', 'Support'],
    disabledListValues: [false, false],
    valueName: '',
    newValueName: '',
    policyID: POLICY_ID,
    target: CONST.REPORT_FIELD_TARGETS.EXPENSE,
};

function renderSection() {
    return render(
        <WorkspaceFieldsSection
            policy={policy}
            policyID={POLICY_ID}
            isEnabled
            pendingAction={undefined}
            fieldFilter={() => true}
            titleKey="workspace.common.reportFields"
            subtitleKey="workspace.reportFields.subtitle"
            importedFromAccountingSoftwareKey="workspace.reportFields.importedFromAccountingSoftware"
            disableTitleKey="workspace.reportFields.disableReportFields"
            disablePromptKey="workspace.reportFields.disableReportFieldsConfirmation"
            addFieldKey="workspace.reportFields.addField"
            createRoute={CREATE_ROUTE}
            fieldTarget={CONST.REPORT_FIELD_TARGETS.EXPENSE}
            getSettingsRoute={(policyID, fieldID) => ROUTES.WORKSPACE_REPORT_FIELDS_SETTINGS.getRoute(policyID, fieldID)}
            upgradeFeatureAlias={CONST.UPGRADE_FEATURE_INTRO_MAPPING.reportFields.alias}
            upgradeBackToRoute={ROUTES.WORKSPACE_REPORTS.getRoute(POLICY_ID)}
            enableFields={jest.fn()}
            openFieldsPage={jest.fn()}
            policyFeature={CONST.POLICY.POLICY_FEATURE.REPORT_FIELDS}
            switchSentryLabel={CONST.SENTRY_LABEL.WORKSPACE.REPORT_FIELDS.ENABLE_SWITCH}
            rowSentryLabel={CONST.SENTRY_LABEL.WORKSPACE.REPORT_FIELDS.ROW}
            addFieldSentryLabel={CONST.SENTRY_LABEL.WORKSPACE.REPORT_FIELDS.ADD_FIELD}
        />,
    );
}

async function pressAddFieldAndGetDraft() {
    renderSection();
    await waitForBatchedUpdates();
    fireEvent.press(screen.getByText('addField'));
    await waitForBatchedUpdates();
    return getOnyxValue(ONYXKEYS.FORMS.WORKSPACE_REPORT_FIELDS_FORM_DRAFT);
}

describe('WorkspaceFieldsSection Add field draft', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await Onyx.clear();
    });

    it('keeps the unfinished list values when Add field is pressed again', async () => {
        // Given a new list field whose values only live in the draft, left there by a closed RHP or a page refresh
        await Onyx.set(ONYXKEYS.FORMS.WORKSPACE_REPORT_FIELDS_FORM_DRAFT, unfinishedDraft);

        // When the admin presses Add field again to finish it
        const draft = await pressAddFieldAndGetDraft();

        // Then the name and list values are still there, so Save on the create page still creates the field with them
        expect(draft?.name).toBe('Department');
        expect(draft?.listValues).toEqual(['Sales', 'Support']);
        expect(Navigation.navigate).toHaveBeenCalledWith(CREATE_ROUTE);
    });

    it('starts a new form when the draft was started in another workspace', async () => {
        // Given an unfinished draft that belongs to a different workspace, so reusing it would leak its values here
        await Onyx.set(ONYXKEYS.FORMS.WORKSPACE_REPORT_FIELDS_FORM_DRAFT, {...unfinishedDraft, policyID: 'OTHER_POLICY'});

        // When the admin presses Add field in this workspace
        const draft = await pressAddFieldAndGetDraft();

        // Then the form is reset and scoped to this workspace and target
        expect(draft?.listValues).toBeUndefined();
        expect(draft?.name).toBe('');
        expect(draft?.policyID).toBe(POLICY_ID);
        expect(draft?.target).toBe(CONST.REPORT_FIELD_TARGETS.EXPENSE);
    });

    it('starts a new form when the draft was started for invoice fields', async () => {
        // Given an unfinished invoice field draft in the same workspace, since both sections share one draft key
        await Onyx.set(ONYXKEYS.FORMS.WORKSPACE_REPORT_FIELDS_FORM_DRAFT, {...unfinishedDraft, target: CONST.REPORT_FIELD_TARGETS.INVOICE});

        // When the admin presses Add field in the report fields section
        const draft = await pressAddFieldAndGetDraft();

        // Then the invoice values aren't carried into the report field form
        expect(draft?.listValues).toBeUndefined();
        expect(draft?.target).toBe(CONST.REPORT_FIELD_TARGETS.EXPENSE);
    });

    it('starts a new form after the admin picked Discard', async () => {
        // Given an unfinished draft that the admin chose to discard from the "Discard changes?" prompt
        await Onyx.set(ONYXKEYS.FORMS.WORKSPACE_REPORT_FIELDS_FORM_DRAFT, unfinishedDraft);
        discardCreateReportFieldsForm();
        await waitForBatchedUpdates();

        // When the admin presses Add field again
        const draft = await pressAddFieldAndGetDraft();

        // Then the discarded values don't come back
        expect(draft?.listValues).toBeUndefined();
        expect(draft?.name).toBe('');
    });
});
