const fs = require('fs');
const path = require('path');

async function run(args) {
  const { root = process.cwd(), query = '' } = args || {};
  if (!query) {
    return [];
  }
  const results = [];
  function walk(dir) {
    const ents = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        walk(p);
      } else if (e.isFile()) {
        if (e.name.toLowerCase().includes(query.toLowerCase())) {
          results.push(p);
        }
      }
    }
  }
  walk(root);
  return results;
}

module.exports = { name: 'file-search', run };
