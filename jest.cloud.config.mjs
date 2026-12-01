import base from './jest.config.cjs';
export default { ...base, testMatch: ['<rootDir>/test/cloud/**/*.cloud.ts'], testTimeout: 300000 };
