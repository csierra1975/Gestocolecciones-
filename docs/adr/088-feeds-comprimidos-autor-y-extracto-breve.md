# 088. Feeds comprimidos y en otras codificaciones, autor y extracto breve

- Estado: Aceptada
- Fecha: 2026-12-22

## Contexto

Al probar los feeds elegidos (#51), Vandal responde en gzip aunque se pida `identity` y en ISO-8859-1, así que la descarga de ADR 047 lo rechazaba. Además, las publicaciones de Webedia usan [CC BY-NC](https://weblogs.webedia.es/condiciones-uso.html): piden atribuir al autor y enlazar sin `nofollow`.

## Decisión

Modifica los puntos 4 y 6 de [ADR 047](047-agregador-de-noticias-con-descarga-segura.md):

1. Se sigue pidiendo `Accept-Encoding: identity`, pero se admite una respuesta en gzip. Se descomprime con `maxOutputLength` igual al tope de 1 MB, así que una bomba de descompresión sigue fallando con `feed_too_large`. Cualquier otra compresión se rechaza.
2. El texto se lee con la codificación que declaren la cabecera o el XML.
3. Se guarda el autor (`dc:creator` o Atom `author.name`), nunca direcciones de correo.
4. El resumen baja de 400 a 150 caracteres.
5. El enlace al original ya no lleva `nofollow` ni `ugc`: las fuentes las elige la administración.
6. Hay una primera pasada 10 segundos después de arrancar.

## Consecuencias

- La licencia de Webedia es solo para uso no comercial: antes de poner publicidad hay que pedir permiso o quitar esas fuentes.
- Vandal [se opone a las recopilaciones de sus artículos](https://vandal.elespanol.com/estaticos/copyright). Se ofrece como fuente recomendada por decisión de quien lleva el proyecto, a sabiendas de ello.
