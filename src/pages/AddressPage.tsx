import ActivityIndicator from '@components/ActivityIndicator';
import AddressForm from '@components/AddressForm';
import DelegateNoAccessWrapper from '@components/DelegateNoAccessWrapper';
import HeaderWithBackButtonAndTitle from '@components/Header/composed/HeaderWithBackButtonAndTitle';
import ScreenWrapper from '@components/ScreenWrapper';

import useGeographicalStateAndCountryFromRoute from '@hooks/useGeographicalStateAndCountryFromRoute';
import useLocalize from '@hooks/useLocalize';
import useThemeStyles from '@hooks/useThemeStyles';

import getAddressPartChange from '@libs/AddressUtils';
import {getCountryCode} from '@libs/CountryUtils';
import type {ForwardedFSClassProps} from '@libs/Fullstory/types';
import Navigation from '@libs/Navigation/Navigation';
import type {BackToParams} from '@libs/Navigation/types';

import type {FormOnyxValues} from '@src/components/Form/types';
import type {Country} from '@src/CONST';
import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import INPUT_IDS from '@src/types/form/HomeAddressForm';
import type {Address} from '@src/types/onyx/PrivatePersonalDetails';

import type {ReactNode} from 'react';
import type {OnyxEntry} from 'react-native-onyx';

import React, {useEffect, useState} from 'react';
import {View} from 'react-native';

type AddressPageProps = ForwardedFSClassProps & {
    /** User's private personal details */
    address?: Address;
    isLoadingApp: OnyxEntry<boolean>;
    /** Function to call when address form is submitted */
    updateAddress: (values: FormOnyxValues<typeof ONYXKEYS.FORMS.HOME_ADDRESS_FORM>) => void;
    title: string;

    /**
     * When true, the underlying AddressForm also requires the zip/postal code. Used by callers
     * that need a complete address (e.g. workspace addresses backing homeAndOffice exclusions).
     */
    shouldRequireZip?: boolean;

    defaultCountry?: Country;
    /** Custom address inputs, rendered inside the form's address context and privacy mask. */
    children?: ReactNode;
} & BackToParams;

type AddressFields = Pick<Address, 'country' | 'state' | 'city' | 'zip'>;

// Applies the URL params the same way a manual pick does: a new country clears state, city and zip, a new state clears city and zip.
function applyUrlParamsToAddress(saved: AddressFields, urlCountry: Country | undefined, urlState: string | undefined): AddressFields {
    if (urlCountry && urlCountry !== saved.country) {
        return {country: urlCountry, state: urlState ?? '', city: '', zip: ''};
    }
    if (urlState && urlState !== saved.state) {
        return {...saved, state: urlState, city: '', zip: ''};
    }
    return saved;
}

function AddressPage({title, address, updateAddress, isLoadingApp = true, backTo, defaultCountry, shouldRequireZip, children, forwardedFSClass}: AddressPageProps) {
    const styles = useThemeStyles();
    const {translate} = useLocalize();

    // Check if country is valid
    const {street} = address ?? {};
    const [street1, legacyStreet2] = street ? street.split('\n') : [undefined, undefined];
    // nullish coalescing cannot be used if explicit line 2 can be an empty string
    const street2 = address?.street2 || legacyStreet2;
    const {state: stateFromUrl, country: countryFromUrl} = useGeographicalStateAndCountryFromRoute();
    // The selectors strip these params after mount, so keep them here. A valid ?state= is always a US state.
    const [urlCountry, setUrlCountry] = useState(countryFromUrl ?? (stateFromUrl ? CONST.COUNTRY.US : undefined));
    const [urlState, setUrlState] = useState(urlCountry === CONST.COUNTRY.US ? stateFromUrl : undefined);
    const initialAddress = applyUrlParamsToAddress({country: address?.country ?? defaultCountry, state: address?.state, city: address?.city, zip: address?.zip}, urlCountry, urlState);
    const [currentCountry, setCurrentCountry] = useState(initialAddress.country);
    const [state, setState] = useState(initialAddress.state);
    const [city, setCity] = useState(initialAddress.city);
    const [zipcode, setZipcode] = useState(initialAddress.zip);

    useEffect(() => {
        if (!address) {
            return;
        }
        const syncedAddress = applyUrlParamsToAddress(address, urlCountry, urlState);
        setState(syncedAddress.state);
        setCurrentCountry(syncedAddress.country);
        setCity(syncedAddress.city);
        setZipcode(syncedAddress.zip);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [address?.state, address?.country, address?.city, address?.zip]);

    const handleAddressChange = (value: unknown, key: unknown) => {
        const addressPartChange = getAddressPartChange(value, key);
        if (!addressPartChange) {
            return;
        }
        const {key: addressPartKey, value: addressPart} = addressPartChange;

        if (addressPartKey === INPUT_IDS.COUNTRY) {
            if (addressPart === currentCountry) {
                return;
            }
            setUrlCountry(undefined);
            setUrlState(undefined);
            setCurrentCountry(getCountryCode(addressPart) ?? '');
            setState('');
            setCity('');
            setZipcode('');
            return;
        }
        if (addressPartKey === INPUT_IDS.STATE) {
            if (addressPart !== urlState) {
                setUrlState(undefined);
            }
            setState(addressPart);
            setCity('');
            setZipcode('');
            return;
        }
        if (addressPartKey === INPUT_IDS.CITY) {
            setCity(addressPart);
            setZipcode('');
            return;
        }
        setZipcode(addressPart);
    };

    return (
        <ScreenWrapper
            enableEdgeToEdgeBottomSafeAreaPadding
            testID="AddressPage"
        >
            <DelegateNoAccessWrapper accessDeniedVariants={[CONST.DELEGATE.DENIED_ACCESS_VARIANTS.DELEGATE]}>
                <HeaderWithBackButtonAndTitle
                    title={title}
                    onBackButtonPress={() => Navigation.goBack(backTo)}
                />
                {isLoadingApp ? (
                    <View style={[styles.flex1, styles.fullScreenLoading]}>
                        <ActivityIndicator size={CONST.ACTIVITY_INDICATOR_SIZE.LARGE} />
                    </View>
                ) : (
                    <AddressForm
                        formID={ONYXKEYS.FORMS.HOME_ADDRESS_FORM}
                        onSubmit={updateAddress}
                        submitButtonText={translate('common.save')}
                        city={city}
                        country={currentCountry}
                        onAddressChanged={handleAddressChange}
                        state={state}
                        street1={street1}
                        street2={street2}
                        zip={zipcode}
                        shouldRequireZip={shouldRequireZip}
                        forwardedFSClass={forwardedFSClass}
                    >
                        {children}
                    </AddressForm>
                )}
            </DelegateNoAccessWrapper>
        </ScreenWrapper>
    );
}

export default AddressPage;
