const { program } = require('commander');
const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const multer = require('multer');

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

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const storage = multer.diskStorage({
  destination: function (req, file, cb) 
  {
    cb(null, cachePath);
  },
  filename: function (req, file, cb) 
  {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});

const upload = multer({ storage: storage });

const inventory = [];

app.get('/RegisterForm.html', (req, res) => 
{
  const formPath = path.join(__dirname, 'RegisterForm.html');
  
  if (!fs.existsSync(formPath)) 
  {
    return res.status(404).json({ error: "Not found" });
  }

  res.status(200).sendFile(formPath);
});

app.all('/RegisterForm.html', (req, res) => 
{
  res.status(405).json({ error: "Method not allowed" });
});

app.get('/SearchForm.html', (req, res) => 
{
  const formPath = path.join(__dirname, 'SearchForm.html');
  
  if (!fs.existsSync(formPath)) 
  {
    return res.status(404).json({ error: "Not found" });
  }

  let formContent = fs.readFileSync(formPath, 'utf8');
  formContent = formContent.replace(/method\s*=\s*["']GET["']/i, 'method="POST"');
  formContent = formContent.replace(/name\s*=\s*["']includePhoto["']/g, 'name="has_photo"');

  res.setHeader('Content-Type', 'text/html');
  res.status(200).send(formContent);
});

app.all('/SearchForm.html', (req, res) => 
{
  res.status(405).json({ error: "Method not allowed" });
});

app.post('/search', (req, res) => 
{
  const itemId = parseInt(req.body.id, 10);
  const item = inventory.find(i => i.id === itemId);

  if (!item) 
  {
    return res.status(404).json({ error: "Not found" });
  }

  const responseItem = { ...item };

  if (req.body.has_photo === 'on' && responseItem.photo) 
  {
    const photoUrl = `http://${options.host}:${options.port}/inventory/${responseItem.id}/photo`;
    responseItem.description = `${responseItem.description} Посилання на фото: ${photoUrl}`;
  }

  res.status(201).json(responseItem);
});

app.all('/search', (req, res) => 
{
  res.status(405).json({ error: "Method not allowed" });
});

app.post('/register', upload.single('photo'), (req, res) => 
{
  const inventoryName = req.body.inventory_name;
  const description = req.body.description;
  const file = req.file;

  if (!inventoryName) 
  {
    return res.status(400).json({ error: "Bad Request: inventory_name is required" });
  }

  const newItem = {
    id: inventory.length > 0 ? inventory[inventory.length - 1].id + 1 : 1,
    inventory_name: inventoryName,
    description: description || "",
    photo: file ? file.filename : null
  };

  inventory.push(newItem);

  res.status(201).json(newItem);
});

app.all('/register', (req, res) => 
{
  res.status(405).json({ error: "Method not allowed" });
});

app.get('/inventory', (req, res) => 
{
  res.status(200).json(inventory);
});

app.all('/inventory', (req, res) => 
{
  res.status(405).json({ error: "Method not allowed" });
});

app.get('/inventory/:id', (req, res) => 
{
  const itemId = parseInt(req.params.id, 10);
  const item = inventory.find(i => i.id === itemId);

  if (!item) 
  {
    return res.status(404).json({ error: "Not found" });
  }

  res.status(200).json(item);
});

app.put('/inventory/:id', (req, res) => 
{
  const itemId = parseInt(req.params.id, 10);
  const item = inventory.find(i => i.id === itemId);

  if (!item) 
  {
    return res.status(404).json({ error: "Not found" });
  }

  if (!req.body || (req.body.inventory_name === undefined && req.body.description === undefined)) 
  {
    return res.status(400).json({ error: "Bad Request: No valid fields to update" });
  }

  if (req.body.inventory_name !== undefined) 
  {
    item.inventory_name = req.body.inventory_name;
  }

  if (req.body.description !== undefined) 
  {
    item.description = req.body.description;
  }

  res.status(200).json(item);
});

app.delete('/inventory/:id', (req, res) => 
{
  const itemId = parseInt(req.params.id, 10);
  const itemIndex = inventory.findIndex(i => i.id === itemId);

  if (itemIndex === -1) 
  {
    return res.status(404).json({ error: "Not found" });
  }

  const item = inventory[itemIndex];

  if (item.photo) 
  {
    const photoFullPath = path.join(cachePath, item.photo);
    if (fs.existsSync(photoFullPath)) 
    {
      fs.unlinkSync(photoFullPath);
    }
  }

  inventory.splice(itemIndex, 1);

  res.status(200).json({ message: "Item successfully deleted", deleted_item: item });
});

app.all('/inventory/:id', (req, res) => 
{
  res.status(405).json({ error: "Method not allowed" });
});

app.get('/inventory/:id/photo', (req, res) => 
{
  const itemId = parseInt(req.params.id, 10);
  const item = inventory.find(i => i.id === itemId);

  if (!item || !item.photo) 
  {
    return res.status(404).json({ error: "Not found" });
  }

  const photoFullPath = path.join(cachePath, item.photo);

  if (!fs.existsSync(photoFullPath)) 
  {
    return res.status(404).json({ error: "Not found" });
  }

  res.setHeader('Content-Type', 'image/jpeg');
  fs.createReadStream(photoFullPath).pipe(res);
});

app.put('/inventory/:id/photo', upload.single('photo'), (req, res) => 
{
  const itemId = parseInt(req.params.id, 10);
  const item = inventory.find(i => i.id === itemId);
  const file = req.file;

  if (!item) 
  {
    if (file) 
    {
      fs.unlinkSync(file.path);
    }
    return res.status(404).json({ error: "Not found" });
  }

  if (!file) 
  {
    return res.status(400).json({ error: "Bad Request: No photo uploaded" });
  }

  if (item.photo) 
  {
    const oldPhotoPath = path.join(cachePath, item.photo);
    if (fs.existsSync(oldPhotoPath)) 
    {
      fs.unlinkSync(oldPhotoPath);
    }
  }

  item.photo = file.filename;

  res.status(200).json(item);
});

app.all('/inventory/:id/photo', (req, res) => 
{
  res.status(405).json({ error: "Method not allowed" });
});

const server = http.createServer(app);

server.listen(options.port, options.host, () => 
{
  console.log(`Server listening on http://${options.host}:${options.port}`);
});