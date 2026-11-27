const { getDefaultConfig } = require('expo/metro-config');
const { resolve } = require('node:path');
const config = getDefaultConfig(__dirname);
config.watchFolders = [...new Set([...config.watchFolders, resolve(__dirname, '../frontend/public')])];
module.exports = config;
