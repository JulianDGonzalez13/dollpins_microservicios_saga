const express = require('express');
const app = express();

app.use(express.json());

const routes = require('./routes');
app.use('/api/ordenes', routes);

const PORT = process.env.PORT || 8082;
app.listen(PORT, () => {
  console.log(`[ms-ordenes] Ejecutándose en puerto ${PORT}`);
});
