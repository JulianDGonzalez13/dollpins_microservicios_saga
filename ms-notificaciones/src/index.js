const express = require('express');
const app = express();

app.use(express.json());

const routes = require('./routes');
app.use('/api/notificaciones', routes);

const PORT = process.env.PORT || 8083;
app.listen(PORT, () => {
  console.log(`[ms-notificaciones] Ejecutándose en puerto ${PORT}`);
});
