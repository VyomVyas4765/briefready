// Placeholder for root scripts whose feature arrives in a later build stage.
const [, , script = 'This command', stage = '?'] = process.argv;
console.log(`"npm run ${script}" isn't available yet. It arrives in build stage ${stage}.`);
