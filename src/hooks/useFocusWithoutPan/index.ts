import {isMobileSafari} from '@libs/Browser';
import {isTextFieldElement} from '@libs/FormElementUtils';
import isHTMLElement from '@libs/isHTMLElement';

import {useEffect} from 'react';

import type UseFocusWithoutPan from './types';

/** A touch that moved further is a drag, not a tap. */
const TAP_SLOP_PX = 10;

/**
 * iOS Safari pans the page to a tapped input the keyboard would cover. Focusing the input before Safari handles the tap
 * stops the pan, for forms and sheets that keep the input above the keyboard themselves. The element can be the input
 * or a container, which covers every text field inside it.
 */
const useFocusWithoutPan: UseFocusWithoutPan = (elementRef, isEnabled) => {
    useEffect(() => {
        const element = elementRef.current;
        if (!isEnabled || !isMobileSafari() || !isHTMLElement(element)) {
            return;
        }

        let touchStart: {x: number; y: number; field: HTMLElement} | undefined;
        const recordTouchStart = (event: TouchEvent) => {
            const touch = event.touches.item(0);
            const field = event.target;
            // A second finger makes it a pinch, not a tap
            touchStart = touch && event.touches.length === 1 && isHTMLElement(field) && isTextFieldElement(field) ? {x: touch.clientX, y: touch.clientY, field} : undefined;
        };
        const forgetTap = () => {
            touchStart = undefined;
        };
        // A second finger outside the element doesn't reach the element's listeners
        const forgetTapOnSecondFinger = (event: TouchEvent) => {
            if (event.touches.length <= 1) {
                return;
            }
            touchStart = undefined;
        };
        const forgetTapOnDrag = (event: TouchEvent) => {
            const touch = event.touches.item(0);
            if (!touch || !touchStart || Math.hypot(touch.clientX - touchStart.x, touch.clientY - touchStart.y) <= TAP_SLOP_PX) {
                return;
            }
            touchStart = undefined;
        };
        const focusInputWithoutScroll = () => {
            // When zoomed, only Safari's pan brings the input into view
            if (!touchStart || document.activeElement === touchStart.field || (window.visualViewport?.scale ?? 1) > 1) {
                return;
            }
            const {field} = touchStart;
            touchStart = undefined;
            field.focus({preventScroll: true});
        };

        element.addEventListener('touchstart', recordTouchStart, {passive: true});
        element.addEventListener('touchmove', forgetTapOnDrag, {passive: true});
        element.addEventListener('touchend', focusInputWithoutScroll, {passive: true});
        element.addEventListener('touchcancel', forgetTap, {passive: true});
        document.addEventListener('touchstart', forgetTapOnSecondFinger, {passive: true});
        return () => {
            document.removeEventListener('touchstart', forgetTapOnSecondFinger);
            element.removeEventListener('touchstart', recordTouchStart);
            element.removeEventListener('touchmove', forgetTapOnDrag);
            element.removeEventListener('touchend', focusInputWithoutScroll);
            element.removeEventListener('touchcancel', forgetTap);
        };
    }, [elementRef, isEnabled]);
};

export default useFocusWithoutPan;
