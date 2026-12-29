import { createPool } from './database.module.js';

describe('createPool', () => {
  it('un error en una conexión inactiva se registra y no tira el proceso', async () => {
    // El pool no conecta hasta la primera consulta: no hace falta una base de datos.
    const pool = createPool('postgres://nadie:nada@127.0.0.1:1/nada');

    expect(() => pool.emit('error', new Error('conexión cortada'))).not.toThrow();

    await pool.end();
  });
});
