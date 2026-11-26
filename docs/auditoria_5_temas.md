# Auditoría de los 5 temas principales del chat de ayuda (26/11/2026)

Temas: **Face ID · Autorizaciones · Co-residentes · Carga de datos · Problemas de acceso** (entrar a la cuenta y entrar al barrio).
Método:
- Cada ficha se comparó contra el texto de los manuales.
- Se buscaron los huecos y las contradicciones entre manuales.
- Se probó con 131 frases de vecinos, incluidas algunas con errores de tipeo.

## Qué se corrigió (publicado)

- **20 fichas nuevas**, todas con cita literal del manual:
  - Face ID: no encuentro Selfie ID, el Face ID de la entrada no me reconoce, me rechazaron la Selfie ID, Face ID para la familia, ¿puedo hacerlo sin usuario?, qué es el Face ID de los accesos.
  - Autorizaciones: invitación sin datos (WhatsApp, 1 a 20 invitados), delivery, remis y proveedores, ver mis autorizaciones, aviso cuando entra alguien, mi visita no figura en la guardia.
  - Co-residentes: corregir los datos de un co-residente, le cargué y no le llega la invitación, qué es Autogestión.
  - Datos: ocultar mi celular a la guardia o dejar de recibir mails.
  - Acceso: iniciar sesión, cambié de celular, la app me pide huella, me cargó un familiar y no tengo usuario, me mandaron un link de visita.
- **Unas 40 fichas corregidas**. Las más importantes:
  - Ya no se le dice a un vecino "casi siempre es la foto" cuando el Face ID no lo reconoce. Eso era inventado.
  - "La barrera no abre con mi tarjeta o tag" ya no se responde como "llave inactiva". Ese era un diagnóstico de un caso puntual.
  - El usuario se presenta como "tu correo o tu DNI" y ya no como "tu DNI" a secas. Los manuales se contradicen en esto.
  - "No me llega el mail o el código": ahora dice primero que revise spam, y que el reenvío lo hace la administración.
  - Seguro ART y antecedentes: dan la dirección web y el botón "Nueva presentación". Antes faltaban. Se juntaron dos fichas que se pisaban.
  - Co-residentes: la ficha avisa que los hijos tienen que ser mayores de 18 y que la invitación la manda la administración (no sale sola). Si no aparece Autogestión, primero hay que buscarla con el botón +.
  - Se reacomodaron preguntas que caían en la ficha equivocada: el timbre contra autorizar visitas, el QR de visitas contra el QR de inscripción, y el Face ID del celular contra el de la entrada.
- **Botones de los 5 temas** apenas hay sesión. Cada botón muestra sus consultas. Se puede seguir escribiendo libre.
- **Resultado con Jev en vivo**: 123 de 131 frases bien (94 %), contra 78 de 92 antes. Sin sesión, 30 de 32 en los temas de ingreso. La batería del buscador local sube de 32 a 33 de 40.
  - Las 8 que fallan son temas que los manuales no cubren. En esas el bot ofrece la ficha más parecida con la opción "Ninguna de estas", que deriva a la central.
- Barrera, tag, control remoto o QR de una visita: como no están en los manuales, el bot lo dice y ofrece la central en vez de forzar una ficha parecida.

## Lo que los manuales NO responden (hoy el bot ofrece la central)

Si se quiere que el bot lo resuelva solo, hace falta que Silicon lo documente.

- **Entrar al barrio:**
  - La barrera no abre con el tag, el control o la patente.
  - El QR de la visita no lee en la entrada.
  - Si el Face ID de la entrada anda sin internet.
- **Face ID:**
  - Face ID para menores de 18.
  - Borrar o dar de baja mi Face ID.
  - Cuánto tarda la aprobación.
  - Error de cámara o la app que se cierra al sacarla.
  - Face ID para la empleada o para visitas.
- **Autorizaciones:**
  - Cancelar o editar la autorización de una **persona**. Solo está documentado para empresas.
  - Cuánto dura el enlace de invitación.
  - Si inquilinos o co-residentes pueden autorizar.
  - Autorizar desde la computadora.
- **Co-residentes:**
  - Dar de baja a un co-residente.
  - Cuántos se pueden cargar.
  - Qué pasa cuando vence el contrato del inquilino.
  - Agregar un copropietario.
- **Datos:**
  - Borrar una mascota.
  - Cambiar la patente.
  - Cuánto tardan en aprobar el seguro.
  - Si avisan cuando vence la ART.
  - Cómo volver a presentar algo rechazado.
- **Cuenta:**
  - Cuenta bloqueada por intentos.
  - No llega el mail de recuperación de clave.
  - Extranjero sin DNI.
  - No encuentro la app en la tienda.
  - Requisitos exactos de la contraseña.

## Para confirmar con Silicon (los manuales se contradicen)

1. **¿El usuario es el mail o el DNI?**
   - Los manuales dicen las dos cosas, según el método de alta.
   - Hoy el bot dice "tu correo o tu DNI".
2. **¿Se usa todavía el código de 6 dígitos?**
   - El instructivo nuevo dice que no: llega un enlace por mail.
   - Otros manuales siguen hablando del código.
   - El bot cubre los dos casos.
3. **Nombres de botones que cambian entre versiones**: "Iniciar sesión" o "Ya tengo una cuenta", y el link de recuperación tiene 4 nombres distintos.
4. **Aprobación de la Selfie ID**: un manual dice "en las próximas horas" y otro no da plazo. El bot no promete plazo.

## Ojo

- **"Autorizar un delivery, remis o proveedor"** sale del manual de **administración**, que describe la app del residente. No hay versión para residentes. Puede tener nombres de botones viejos.
- **Puertas internas** (gimnasio, SUM) **no se cargó**: solo está en el manual de administración e incluye reglas sensibles, como lotes morosos.
- **Las fichas nuevas no tienen todavía capturas con círculo rojo**: hay que asignarlas.
- **Jev (el que entiende las consultas)** se entera de las fichas nuevas hasta 30 minutos después de publicar.
