/**
 * Motion's animation features (layout animations for the sliding tab pills, drag for sheets), loaded in their
 * own chunk after the page appears. Components use the light `m` elements; until these arrive they render
 * without animating, which is also what reduced motion looks like.
 */
import { domMax } from 'motion/react';

export default domMax;
