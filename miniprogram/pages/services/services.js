const base=require('../../utils/service-categories')(require('../../utils/service-search')(require('../../utils/services')()));
require('../../utils/appearance').registerPage(require('../../utils/market-entry')('service',base));
