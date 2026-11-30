/**
 * Builds the HTML that expense description saves send to the backend, and checks it against the backend size limit.
 * Validation and saving share this parse so the value we check is the value we send.
 */
import CONST from '@src/CONST';

import {getParsedComment} from './ReportUtils';
import {isValidInputLength} from './ValidationUtils';

/** Converts a markdown description into the HTML sent to the backend. */
function getParsedMoneyRequestDescription(description: string): string {
    return getParsedComment(description);
}

/** The backend limits the parsed HTML in UTF-8 bytes, so links, line breaks, escaped characters and multibyte text count more than they look. */
function isMoneyRequestDescriptionTooLong(description: string): boolean {
    return !isValidInputLength(getParsedMoneyRequestDescription(description), CONST.DESCRIPTION_LIMIT).isValid;
}

export {getParsedMoneyRequestDescription, isMoneyRequestDescriptionTooLong};
