import { KangqoreVisSeeder } from '../src/kangqore-vis/core/KangqoreVisSeeder';

// npm run kangqore-vis:seed — seeds KangqoreVis from the site manifests in
// shared/. Safe to re-run: existing rows change only where the site changed.
async function main(): Promise<number> {
  console.log('⚡ KangqoreVis seed starting…');
  const report = await KangqoreVisSeeder.run();
  console.log(KangqoreVisSeeder.summarize(report));
  return report.ran ? 0 : 1;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error('kangqore-vis.seed.error', err);
    process.exit(1);
  });
