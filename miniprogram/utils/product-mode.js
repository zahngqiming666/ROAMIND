const LOCAL_DEMO_KEY = 'roamind-local-demo';
function demoEnabled(platform = typeof wx === 'undefined' ? null : wx) {
  try {
    return platform?.getAccountInfoSync?.().miniProgram.envVersion === 'develop'
      && platform.getStorageSync(LOCAL_DEMO_KEY) === true;
  } catch { return false; }
}
module.exports = {demoEnabled, LOCAL_DEMO_KEY};
