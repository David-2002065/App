import {getParsedMoneyRequestDescription, isMoneyRequestDescriptionTooLong} from '@libs/MoneyRequestDescriptionUtils';
import StringUtils from '@libs/StringUtils';

import CONST from '@src/CONST';

describe('MoneyRequestDescriptionUtils', () => {
    it('counts UTF-8 bytes of the parsed HTML, not typed characters', () => {
        // Given descriptions of 500 and 501 "é", each 2 bytes in UTF-8
        const atLimit = 'é'.repeat(500);
        const overLimit = 'é'.repeat(501);

        // When they are checked against the backend limit
        // Then 1,000 bytes is allowed and 1,002 bytes is rejected, even though both are far under 1,000 characters
        expect(isMoneyRequestDescriptionTooLong(atLimit)).toBe(false);
        expect(isMoneyRequestDescriptionTooLong(overLimit)).toBe(true);
    });

    it('rejects a short description whose links expand past the limit', () => {
        // Given about 400 typed characters made of links, which the parser turns into anchor tags
        const withLinks = 'see https://example.com/x '.repeat(16).trim();
        const withoutLinks = 'see example dot com slash x '.repeat(16).trim();

        // When both are checked
        // Then only the one with links is over the limit, because the anchor markup is what gets sent
        expect(withLinks.length).toBeLessThan(CONST.DESCRIPTION_LIMIT);
        expect(isMoneyRequestDescriptionTooLong(withLinks)).toBe(true);
        expect(isMoneyRequestDescriptionTooLong(withoutLinks)).toBe(false);
    });

    it('rejects line breaks and escaped characters that grow when parsed', () => {
        // Given text under the character limit made of new lines and characters the parser escapes
        const lineBreaks = 'a\n'.repeat(200).trim();
        const escaped = 'a & b < c '.repeat(80).trim();

        // When they are checked
        // Then each is over the limit because "<br />" and "&amp;"/"&lt;" are what the backend measures
        expect(lineBreaks.length).toBeLessThan(CONST.DESCRIPTION_LIMIT);
        expect(escaped.length).toBeLessThan(CONST.DESCRIPTION_LIMIT);
        expect(isMoneyRequestDescriptionTooLong(lineBreaks)).toBe(true);
        expect(isMoneyRequestDescriptionTooLong(escaped)).toBe(true);
    });

    it('allows a plain description at exactly the limit', () => {
        // Given 1,000 plain ASCII characters, which parse to the same 1,000 bytes
        const plain = 'a'.repeat(CONST.DESCRIPTION_LIMIT);

        // When it is checked
        // Then it is allowed, so descriptions that saved before still save
        expect(StringUtils.getUTF8ByteLength(getParsedMoneyRequestDescription(plain))).toBe(CONST.DESCRIPTION_LIMIT);
        expect(isMoneyRequestDescriptionTooLong(plain)).toBe(false);
    });
});
