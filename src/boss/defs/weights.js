/** A skill's pick weight per phase; a missing phase repeats the one before it. */
export const weights = (p1, p2 = p1, p3 = p2, p4 = p3) => ({ P1: p1, P2: p2, P3: p3, P4: p4 });
