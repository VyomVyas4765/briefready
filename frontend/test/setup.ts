import { MotionGlobalConfig } from 'motion/react';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import '../src/i18n';
import '../src/i18n/extra';

afterEach(cleanup);

// Motion's animations finish on timers after a test has cleaned up; tests check results, not motion.
MotionGlobalConfig.skipAnimations = true;
