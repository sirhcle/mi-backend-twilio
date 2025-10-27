// --- PASO 1: Importar las herramientas ---

// Importamos la herramienta de "twilio" que instalamos con npm.
// Usamos "import" que es la forma moderna de Node.js para importar paquetes.
import twilio from 'twilio';

// --- PASO 2: Configurar las variables de entorno ---

// Aquí le decimos a Node.js que busque "variables de entorno" para
// nuestras claves secretas. Piensa en "process.env" como un
// contenedor seguro para tus contraseñas.
//
// NUNCA escribas tus claves secretas directamente en el código.
// Más tarde, configuraremos estas variables en el panel de Vercel.
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioNumber = process.env.TWILIO_WHATSAPP_NUMBER; // Tu número de Twilio

// --- PASO 3: Inicializar el cliente de Twilio ---

// Creamos un "cliente" de Twilio, que es un objeto que sabe
// cómo comunicarse con la API de Twilio de forma segura.
const client = twilio(accountSid, authToken);

// --- PASO 4: Definir la Función Serverless (El corazón de tu API) ---

// Vercel espera que exportemos por defecto una función llamada "handler".
// "req" (request) es la información que RECIBIMOS (de Flutter).
// "res" (response) es la información que ENVIAMOS DE VUELTA (a Flutter).
export default async function handler(req, res) {
  
  // --- PASO 5: Seguridad y Validación ---
  
  // Solo permitiremos que esta función se ejecute si el método es "POST".
  // Tu app de Flutter deberá hacer una petición POST.
  if (req.method !== 'POST') {
    // Si no es POST, respondemos con un error 405 "Método no permitido".
    return res.status(405).json({ error: 'Método no permitido. Usa POST.' });
  }

  // --- PASO 6: Leer los datos que envía Flutter ---

  // El "body" de la petición es donde Flutter pondrá los datos.
  // Esperamos un JSON como: { "to": "+123456789", "message": "Hola mundo" }
  const { to, message } = req.body;

  // Validamos que los datos necesarios hayan llegado.
  if (!to || !message) {
    return res.status(400).json({ error: 'Faltan los parámetros "to" o "message" en el body' });
  }
  
  // --- PASO 7: Enviar el mensaje usando Twilio ---

  // Usamos un bloque "try...catch" para manejar cualquier error que
  // pueda ocurrir al contactar a Twilio.
  try {
    
    // Esta es la llamada MÁGICA.
    // Le decimos al cliente de Twilio que "cree un mensaje".
    const twilioResponse = await client.messages.create({
      from: twilioNumber,       // De: Nuestro número de Twilio
      to: `whatsapp:${to}`,     // Para: El número del usuario (con el prefijo "whatsapp:")
      body: message,            // El mensaje de texto
    });

    // Si todo sale bien, imprimimos en la consola de Vercel (para depuración)
    console.log('Mensaje enviado con SID:', twilioResponse.sid);

    // Y le respondemos a Flutter que todo salió bien.
    res.status(200).json({ success: true, sid: twilioResponse.sid });

  } catch (error) {
    
    // Si algo sale mal (ej. el número no existe, el token es inválido)
    // Twilio nos dará un error.
    console.error('Error al enviar el mensaje de Twilio:', error);
    
    // Le respondemos a Flutter con un error 500 (Error del Servidor)
    // y adjuntamos el mensaje de error para que sepa qué pasó.
    res.status(500).json({ success: false, error: error.message });
  }
}
