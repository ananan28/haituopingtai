'use strict';
const translations=require('./translation-store');
module.exports={
  preload:require.resolve('./wa-preload'),
  install:require('./wa-dom-hook').install,
  flush:()=>translations.flush(),
  register(options) {
    translations.init(options.app);
    require('./wa-ipc').register(options);
  }
};
