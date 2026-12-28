// The review's tip: one thing to try next run, picked from what cost this quarter the most.
// Off: the review has no tip.
import { timeFor } from './time.js';

export const reviewTip = {
  id: 'tips',
  review(g, r) {
    const score = r.vitals + r.goodwill + r.extra.reduce((t, e) => t + e.points, 0);
    const lost = Object.values(g.stakeholders || {}).filter((s) => s.goodwill <= 0).length;
    const lag = g.features.time ? timeFor(g).lag : 0;
    r.tip = g.ended === 'goodwill' ? 'talk before you overrule. A won argument costs no goodwill, and a lost one still leaves you the choice.'
      : r.late ? `front-load the big fixes. Real visitors trail the lab by ${lag} ${lag === 1 ? 'sprint' : 'sprints'}, so the last ones barely count.`
        : g.flipped?.length ? 'read the line under each request. The person behind a hidden consequence is watching that sprint.'
          : lost ? 'leave nobody at zero. Each person who stops trusting you costs a point at the review.'
            : (g.debt || 0) >= 5 ? 'pay down tech debt before it reaches 5. After that, every fix costs a point more.'
              : r.vitals === 0 ? 'investigate before you fix. The readouts point at the real cause, and a fake fix costs the same as a real one.'
                : r.vitals === 2 && score >= 4 ? 'try the next company up, or a different dev.'
                  : 'get every vital to green, not just out of the red. That is the difference between kept and promoted.';
    return r;
  },
};
