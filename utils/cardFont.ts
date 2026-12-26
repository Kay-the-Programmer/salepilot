/** The app's own font, for the cards that are drawn as pictures. */
export const CARD_FONT = '"Plus Jakarta Sans", Arial, Helvetica, sans-serif';

/**
 * Wait until the font can draw this text.
 *
 * A canvas never waits: draw before the font has arrived and the picture is in
 * Arial for good. Given up on after three seconds, or if it cannot load at
 * all, because a card in Arial is still a card.
 */
export const cardFontReady = async (text: string): Promise<void> => {
    try {
        await Promise.race([
            document.fonts.load(`800 40px ${CARD_FONT}`, text),
            new Promise(resolve => setTimeout(resolve, 3000)),
        ]);
    } catch { /* drawn in the fallback */ }
};
