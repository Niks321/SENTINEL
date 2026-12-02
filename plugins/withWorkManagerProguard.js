const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const PROGUARD_RULES = `
# Keep AndroidX WorkManager & Room database implementations for R8 release builds
-keep class androidx.work.** { *; }
-keep class * extends androidx.room.RoomDatabase
-keepclassmembers class * extends androidx.room.RoomDatabase {
    public <init>();
}
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
`;

module.exports = function withWorkManagerProguard(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const proguardPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro',
      );
      let contents = '';
      if (fs.existsSync(proguardPath)) {
        contents = fs.readFileSync(proguardPath, 'utf8');
      }
      if (!contents.includes('androidx.work.impl.WorkDatabase_Impl')) {
        fs.writeFileSync(proguardPath, `${contents.trimEnd()}\n${PROGUARD_RULES}`, 'utf8');
      }
      return modConfig;
    },
  ]);
};
