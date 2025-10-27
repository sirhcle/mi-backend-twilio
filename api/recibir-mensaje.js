// --- PASO 1: Importar las herramientas ---

// Importamos "firebase-admin" (que instalamos con npm) para poder
// conectarnos y escribir en nuestra base de datos Firestore.
import admin from 'firebase-admin';

// Importamos "twilio" de nuevo. Esta vez no es para enviar mensajes,
// sino para CONSTRUIR la respuesta XML que a Twilio le gusta recibir.
import twilio from 'twilio';

// --- PASO 2: Configuración de Firebase Admin (¡Esta parte es delicada!) ---

// Las funciones serverless a veces se "reciclan". Necesitamos
// comprobar si Firebase ya se inicializó para no hacerlo dos veces.
function initializeFirebaseAdmin() {
  // Si ya hay una app de admin inicializada, simplemente la devolvemos.
  if (admin.apps.length > 0) {
    return admin.app();
  }

  // Si no, la inicializamos.
  // Obtenemos la variable de entorno FIREBASE_SERVICE_ACCOUNT
  const serviceAccountBase64 = process.env.FIREBASE_SERVICE_ACCOUNT;
  
  if (!serviceAccountBase64) {
    console.error('ERROR CRÍTICO: La variable de entorno FIREBASE_SERVICE_ACCOUNT no está definida.');
    return null; // No podemos continuar sin credenciales.
  }

  // La variable de entorno es un string largo en Base64.
  // Aquí la decodificamos de vuelta a un string JSON normal.
  const serviceAccountJson = Buffer.from(serviceAccountBase64, 'base64').toString('ascii');
  
  // Convertimos ese string JSON en un objeto de verdad.
  const serviceAccount = JSON.parse(serviceAccountJson);

  // ¡Inicializamos la app de Firebase!
  return admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

// Ejecutamos la función de inicialización
const firebaseApp = initializeFirebaseAdmin();

// Creamos un objeto "db" para interactuar con Firestore.
// Si firebaseApp es null (porque faltó la variable), db será null.
const db = firebaseApp ? admin.firestore(firebaseApp) : null;

// --- PASO 3: Definir la Función Serverless (El Webhook) ---

export default async function handler(req, res) {
  
  // --- PASO 4: Validación ---
  
  // Primero, revisamos si nuestra base de datos se conectó bien.
  if (!db) {
    console.error('Error: Firestore no está inicializado. Revisa las variables de entorno.');
    return res.status(500).send('Error interno del servidor: Fallo de conexión con DB');
  }

  // Segundo, Twilio SIEMPRE llamará a este webhook usando POST.
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido. Usa POST.' });
  }

  // --- PASO 5: Leer los datos que envía Twilio ---

  // Twilio no envía un JSON. Envía datos de formulario (form-urlencoded).
  // Vercel los convierte por nosotros y los pone en "req.body".
  
  // "Body" (con B mayúscula) es el texto del mensaje que envió el usuario.
  const incommingMessage = req.body.Body;
  
  // "From" (con F mayúscula) es el número del usuario.
  // (ej: "whatsapp:+5218112345678")
  const fromNumber = req.body.From;

  console.log(`Mensaje recibido de ${fromNumber}: ${incommingMessage}`);

  // --- PASO 6: Guardar el mensaje en Firestore ---

  // Para organizar los chats, usaremos el número de teléfono (sin el prefijo)
  // como el "ID" del documento de chat.
  const chatID = fromNumber.replace('whatsapp:', ''); // ej: "+5218112345678"

  try {
    // Aquí le decimos a Firestore:
    await db
      .collection('chats')        // 1. Ve a la colección "chats"
      .doc(chatID)                // 2. Busca el documento con este ID de chat
      .collection('mensajes')     // 3. Dentro, ve a la sub-colección "mensajes"
      .add({                      // 4. Añade un nuevo documento con estos datos:
        texto: incommingMessage,
        enviadoPor: 'usuario', // Para saber en Flutter quién envió qué
        timestamp: admin.firestore.FieldValue.serverTimestamp(), // La hora del servidor
      });

    console.log('Mensaje guardado exitosamente en Firestore');

    // --- PASO 7: Responder a Twilio (¡MUY IMPORTANTE!) ---

    // Si no respondemos, Twilio pensará que nuestro webhook falló
    // y seguirá intentando enviar el mensaje, creando duplicados.
    
    // Creamos una respuesta vacía usando TwiML (el XML de Twilio)
    const { MessagingResponse } = twilio.twiml;
    const twiml = new MessagingResponse();

    // Enviamos la respuesta.
    res.setHeader('Content-Type', 'text/xml');
    res.status(200).send(twiml.toString());

  } catch (error) {
    
    // Si algo falla (ej. permisos de Firestore)
    console.error('Error al guardar en Firestore:', error);
    
    // Le avisamos a Twilio que algo salió mal.
    const { MessagingResponse } = twilio.twiml;
    const twiml = new MessagingResponse();
    twiml.message('Hubo un error de nuestro lado al procesar tu mensaje.');
    
    res.setHeader('Content-Type', 'text/xml');
    res.status(500).send(twiml.toString());
  }
}
