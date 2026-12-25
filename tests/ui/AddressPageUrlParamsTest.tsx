import {act, render} from '@testing-library/react-native';

import AddressPage from '@pages/AddressPage';

import CONST from '@src/CONST';
import type {Address} from '@src/types/onyx/PrivatePersonalDetails';

import React, {useEffect} from 'react';

type FormProps = Record<string, unknown> & {country?: string; onAddressChanged: (value: unknown, key: unknown) => void};

const mockRouteParams: {state?: string; country?: string} = {};
const mockLastForm: {props?: FormProps} = {};

jest.mock('@hooks/useGeographicalStateAndCountryFromRoute', () => jest.fn(() => ({...mockRouteParams})));
jest.mock('@hooks/useLocalize', () => jest.fn(() => ({translate: (key: string) => key})));
jest.mock('@hooks/useThemeStyles', () => jest.fn(() => ({})));
jest.mock('@libs/Navigation/Navigation', () => ({goBack: jest.fn()}));
jest.mock(
    '@components/ScreenWrapper',
    () =>
        ({children}: {children: React.ReactNode}) =>
            children,
);
jest.mock(
    '@components/DelegateNoAccessWrapper',
    () =>
        ({children}: {children: React.ReactNode}) =>
            children,
);
jest.mock('@components/HeaderWithBackButton', () => () => null);

// Mirrors the real selectors: each applies its route param on mount and then strips it, and StateSelector only exists on the US form.
function MockSelector({param, inputID, onChange}: {param: 'state' | 'country'; inputID: string; onChange: FormProps['onAddressChanged']}) {
    useEffect(() => {
        const value = mockRouteParams[param];
        if (!value) {
            return;
        }
        onChange(value, inputID);
        delete mockRouteParams[param];
    }, [param, inputID, onChange]);
    return null;
}

jest.mock('@components/AddressForm', () => (props: FormProps) => {
    mockLastForm.props = props;
    return (
        <>
            <MockSelector
                param="country"
                inputID="country"
                onChange={props.onAddressChanged}
            />
            {props.country === 'US' && (
                <MockSelector
                    param="state"
                    inputID="state"
                    onChange={props.onAddressChanged}
                />
            )}
        </>
    );
});

// IP-based default country, used while there is no saved address.
const DEFAULT_COUNTRY = CONST.COUNTRY.US;

function renderPage(address?: Address) {
    return render(
        <AddressPage
            title="Address"
            address={address}
            isLoadingApp={false}
            updateAddress={jest.fn()}
            defaultCountry={DEFAULT_COUNTRY}
        />,
    );
}

describe('AddressPage URL params', () => {
    beforeEach(() => {
        delete mockRouteParams.state;
        delete mockRouteParams.country;
        mockLastForm.props = undefined;
    });

    it('applies ?state= over a saved US state', () => {
        // Given a saved California address and a deep link with state=MO
        mockRouteParams.state = 'MO';

        // When the page mounts with the saved address already loaded
        renderPage({street: '1 Main St', city: 'San Francisco', state: 'CA', zip: '94105', country: CONST.COUNTRY.US});

        // Then the URL state wins over the saved one and, like a manual pick, the California city and zip are cleared
        expect(mockLastForm.props?.state).toBe('MO');
        expect(mockLastForm.props?.country).toBe(CONST.COUNTRY.US);
        expect(mockLastForm.props?.city).toBe('');
        expect(mockLastForm.props?.zip).toBe('');
    });

    it('switches a non-US saved address to US when ?state= is given', () => {
        // Given a saved French address, where the form has no StateSelector to read the param
        mockRouteParams.state = 'MO';

        // When the page mounts
        renderPage({street: '1 Main Street', city: 'Paris', state: 'Paris', zip: '75001', country: 'FR'});

        // Then a valid US state code moves the form to US and shows Missouri
        expect(mockLastForm.props?.country).toBe(CONST.COUNTRY.US);
        expect(mockLastForm.props?.state).toBe('MO');
    });

    it('keeps ?state= when the saved address loads after mount', () => {
        // Given the deep link opens on the US default form before the saved address is in Onyx
        mockRouteParams.state = 'MO';
        const {rerender} = renderPage(undefined);

        // When the saved California address arrives after StateSelector already stripped the param
        rerender(
            <AddressPage
                title="Address"
                address={{street: '1 Main St', city: 'San Francisco', state: 'CA', zip: '94105', country: CONST.COUNTRY.US}}
                isLoadingApp={false}
                updateAddress={jest.fn()}
                defaultCountry={DEFAULT_COUNTRY}
            />,
        );

        // Then the late sync doesn't overwrite the URL state or bring back the California city and zip
        expect(mockLastForm.props?.state).toBe('MO');
        expect(mockLastForm.props?.city).toBe('');
        expect(mockLastForm.props?.zip).toBe('');
    });

    it('does not write the country code into the zip when ?country= matches the form country', () => {
        // Given no saved address, a US default country and a deep link with country=US
        mockRouteParams.country = CONST.COUNTRY.US;

        // When CountrySelector applies the param on mount
        renderPage(undefined);

        // Then the same-country change is ignored instead of falling through to the zip branch
        expect(mockLastForm.props?.country).toBe(CONST.COUNTRY.US);
        expect(mockLastForm.props?.zip).toBeUndefined();
    });

    it('lets a manual state pick replace the URL state', () => {
        // Given the page opened with state=MO
        mockRouteParams.state = 'MO';
        renderPage({street: '1 Main St', city: 'San Francisco', state: 'CA', zip: '94105', country: CONST.COUNTRY.US});

        // When the user picks Texas
        act(() => mockLastForm.props?.onAddressChanged('TX', 'state'));

        // Then the pick is shown
        expect(mockLastForm.props?.state).toBe('TX');
    });

    it('clears the saved state, city and zip when ?country= changes the country', () => {
        // Given a saved French address and a deep link with country=US
        mockRouteParams.country = CONST.COUNTRY.US;

        // When the page mounts
        renderPage({street: '1 Main Street', city: 'Paris', state: 'IDF', zip: '75001', country: 'FR'});

        // Then the form is US and none of the French values are kept, like a manual country pick
        expect(mockLastForm.props?.country).toBe(CONST.COUNTRY.US);
        expect(mockLastForm.props?.state).toBe('');
        expect(mockLastForm.props?.city).toBe('');
        expect(mockLastForm.props?.zip).toBe('');
    });

    it('keeps the saved address when ?country= matches the saved country', () => {
        // Given a saved California address and a deep link with country=US
        mockRouteParams.country = CONST.COUNTRY.US;

        // When the page mounts
        renderPage({street: '1 Main St', city: 'San Francisco', state: 'CA', zip: '94105', country: CONST.COUNTRY.US});

        // Then nothing changes because the country is the same
        expect(mockLastForm.props?.state).toBe('CA');
        expect(mockLastForm.props?.city).toBe('San Francisco');
        expect(mockLastForm.props?.zip).toBe('94105');
    });
});
