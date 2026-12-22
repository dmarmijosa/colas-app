# Notas:

Este es un pequeño servidor de express listo para ejecutarse y servir la carpeta public en la web.

Recuerden que deben de reconstruir los módulos de node con el comando

```
npm install
```

## Pruebas

`npm ci` instala las versiones del lockfile. Ejecuta `npm start` para
usar las páginas de nuevo ticket, escritorio y pantalla pública.
Los escritorios deben identificarse con un entero positivo. Las solicitudes
inválidas o sin confirmación Socket.IO no consumen tickets ni provocan
avisos de nuevos turnos.

`npm test` (verificado con Node.js 24) abre el servidor y clientes Socket.IO locales
con un archivo de datos temporal; no altera el archivo de la aplicación.
Este es un ejercicio local: las dependencias antiguas se mantienen y no se
recomienda exponer el servidor a Internet.
