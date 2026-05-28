const { program } = require('commander');
const fs = require('fs');
const path = require('path');

program
  .requiredOption("-h, --host <address>")
  .requiredOption("-p, --port <number>")
  .requiredOption("-c, --cache <directory>");

program.parse();
const options = program.opts();

const cachePath = path.join(__dirname, options.cache);

if (!fs.existsSync(cachePath)) 
{
  fs.mkdirSync(cachePath, { recursive: true });
}

const server = http.createServer(async (req, res) => {})

server.listen(options.port, options.host, () => 
{
  console.log(`Server listening on http://${options.host}:${options.port}`);
});