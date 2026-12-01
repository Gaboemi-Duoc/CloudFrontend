# CloudEvaluacion - Frontend (React + TypeScript + Vite)

Interfaz de usuario del sistema académico CloudEvaluacion para la asignatura DSY1107 Desarrollo Cloud Native. Construida con React + TypeScript + Vite, implementa autenticación segura con AWS Cognito mediante Authorization Code + PKCE, se comunica con el Backend BFF a través de AWS API Gateway y consume flujos asíncronos basados en Kafka y SNS/SQS.

> **Nota:** Este repositorio contiene solo el frontend. El backend BFF, los consumidores serverless, los consumers de Kafka y las colas se documentan en sus respectivos repositorios (`CloudEvaluacion`, `CloudLambda` y `CloudKafkaConsumers`).

---

## 1. Contexto y Alcance (40% IA y Contexto)

### 1.1 Levantamiento del Problema

Las instituciones educativas requieren plataformas escalables que soporten alta concurrencia (inscripciones, pagos) sin degradar la experiencia de usuario. Los sistemas monolíticos tradicionales presentan problemas de acoplamiento y latencia. CloudEvaluacion nace como una solución Cloud Native orientada a eventos, separando las lecturas (síncronas) de las escrituras y procesos transaccionales (asíncronos), garantizando alta disponibilidad y resiliencia.

### 1.2 Requerimientos Funcionales (RF)

- **RF1:** El sistema debe permitir a los usuarios autenticarse mediante AWS Cognito (Hosted UI) usando roles (`Admin`, `Teacher`, `Student`).
- **RF2:** El sistema debe permitir a los administradores crear cursos, asignar profesores y definir/editar precios.
- **RF3:** Los docentes pueden inscribir alumnos y crear tareas en sus cursos asignados.
- **RF4:** Los estudiantes pueden inscribirse en cursos gratuitos y visualizar sus tareas.
- **RF5:** Los estudiantes pueden comprar cursos pagados. El flujo de pago debe procesarse de forma asíncrona vía Kafka y reflejarse en el historial del estudiante.
- **RF6:** El sistema debe generar reportes y enviar notificaciones por correo mediante el flujo SNS → SQS → Lambda.
- **RF7:** El sistema debe registrar logs de las transacciones en DynamoDB mediante un consumidor de Kafka.

### 1.3 Requerimientos No Funcionales (RNF)

- **RNF1 (Rendimiento):** Las operaciones de escritura (creación de cursos, pagos) no deben bloquear al cliente; el BFF debe responder `202 Accepted` rápidamente.
- **RNF2 (Seguridad):** El frontend no gestiona credenciales; delega en Cognito (PKCE). Todas las peticiones al API Gateway deben incluir el `id_token` y un secreto compartido (`x-secret-gateway`).
- **RNF3 (Disponibilidad):** Uso de arquitectura orientada a eventos (Kafka y SQS) para tolerar fallos en los servicios downstream.
- **RNF4 (Consistencia):** El frontend debe manejar la consistencia eventual mediante polling y recargas diferidas.

### 1.4 Historias de Usuario / Casos de Uso

- **US1 (Admin):** Como administrador, quiero ver el historial de pagos en tiempo real y generar reportes para auditar las finanzas.
- **US2 (Estudiante):** Como estudiante, quiero comprar un curso con mi tarjeta y ver cómo mi estado de pago cambia de `pending` a `completed` sin recargar la página.
- **US3 (Profesor):** Como profesor, quiero crear tareas para mis cursos y que los alumnos las vean reflejadas de forma asíncrona.

### 1.5 Tipos de Roles y Alcance

| Rol | Alcance en el Frontend |
| :--- | :--- |
| **Admin** | Panel total: CRUD de cursos, edición de precios, visualización de pagos (Kafka), generación de reportes, inscripción manual. |
| **Teacher** | Vista de sus cursos, listado de alumnos, creación de tareas, inscripción de alumnos. |
| **Student** | Catálogo de cursos (gratuitos y de pago), flujo de compra (polling de estado), historial de pagos, visualización de tareas. |

### 1.6 Flujos de la Aplicación

- **Flujo de Inicio de Sesión:** React → Cognito Hosted UI → PKCE Flow → `localStorage` (`id_token`) → API Gateway.
- **Flujo de Compra (Kafka):** `StudentDashboard` → `POST /api/student/courses/:id/pay` → BFF (EC2) → Kafka (Payment topic) → Consumers (2) → Supabase (Actualiza estado). El frontend hace polling a `GET /api/student/payments/:id` hasta que el estado sea `completed` o `failed`.
- **Flujo de Escritura CRUD (SNS):** Frontend → `POST /api/admin/courses` → BFF → SNS → SQS → Lambda → Supabase. El frontend refresca a los `1500ms`.

---

## 2. Arquitectura y Diagramas C4

El frontend participa del siguiente flujo end-to-end del sistema, el cual incorpora los servicios de la nube y la mensajería asíncrona:

```text
+--------------+    HTTPS     +--------------+    HTTP     +------------------+
|              |------------->|              |------------>|                  |
|  React SPA   |  Bearer JWT  | AWS API      |  + header   |  EC2             |
|  (Vercel)    |              | Gateway      |  X-Secret-  |  +------------+  |
|              |<-------------| (HTTP API)   |  Gateway    |  | Spring Boot|  |
+--------------+              +--------------+             |  | BFF (Docker)|  |
       |                                                     |  +-----+------+  |
       |  Authorization Code                                          |
       v                                                              |
+--------------+                                                      |
| AWS Cognito  |                                                      | (Asíncrono)
| (User Pool)  |                                                      v
+--------------+                                           +------------------+
                                                           |    Apache Kafka  |
                                                           |  (EC2 / Topics)  |
                                                           +--------+---------+
                                                                    |
                                          +-------------------------+------------------------+
                                          |                                                  |
                                          v                                                  v
                               +------------------+                               +------------------+
                               | Node.js Consumer |                               | Node.js Consumers|
                               | (DynamoDB Logs)  |                               | (Payments Worker)|
                               +--------+---------+                               +--------+---------+
                                        |                                                  |
                                        v                                                  v
                               +------------------+                               +------------------+
                               |    DynamoDB      |                               |    Supabase      |
                               |  (NoSQL Logs)    |                               |   (PostgreSQL)   |
                               +------------------+                               +------------------+

// Flujo de Notificaciones y Reportes (BFF -> SNS -> SQS -> Lambda)
+------------------+      +------------------+      +------------------+      +------------------+
|   BFF (EC2)      |----->|    AWS SNS       |----->|    AWS SQS       |----->|   AWS Lambda     |
| (Reportes/CRUD)  |      | (Topic: Events)  |      | (Db/Notif Queue) |      | (Consumer)       |
+------------------+      +------------------+      +------------------+      +--------+---------+
                                                                                       |
                                                                                       v
                                                                              +------------------+
                                                                              | Supabase (DB) o  |
                                                                              | Notification API |
                                                                              +------------------+
```

### 2.1 Diagrama C2 (Contexto del Sistema)

El frontend (Vercel) interactúa con el API Gateway, el cual enruta las peticiones al BFF desplegado en una instancia EC2 (Dockerizado). El BFF se comunica con Cognito para validar tokens, con Kafka para eventos transaccionales (pagos y logs hacia DynamoDB) y con SNS para eventos de dominio (notificaciones y escrituras). Los consumidores de Kafka y las Lambdas se encargan de persistir en DynamoDB y Supabase respectivamente.

### 2.2 Diagrama C3 (Componentes del Frontend)

El proyecto frontend está estructurado en las siguientes capas y componentes:

- **Vistas (Pages):** `Home`, `AdminCourses`, `TeacherCourses`, `TeacherCourseDetail`, `StudentDashboard`.
- **Componentes UI:** `Layout` (navegación y header), `RequireRole` (guard de rutas).
- **Servicios/Clientes:** `api.ts` (Cliente HTTP centralizado que inyecta JWT y secretos), `auth.ts` (Configuración de OIDC).
- **Gestión de Estado:** Hooks de React (`useState`, `useEffect`) para estado local y polling; `react-oidc-context` para estado de sesión global.
- **Modelos:** `types.ts` (DTOs compartidos: `Course`, `Task`, `Payment`, `Enrollment`, `Me`).

---

## 3. Patrón Asíncrono y Nuevos Flujos

### 3.1 Estrategia de Sincronización con la UI

Debido a que el backend es orientado a eventos, el frontend implementa:

- **Actualización Optimista:** Se limpian los formularios y se muestra un mensaje de éxito tras recibir `202 Accepted`.
- **Recarga Diferida:** Para operaciones CRUD (crear curso, tarea), se usa `setTimeout(() => load(), 1500)` para dar tiempo a SQS/Lambda de escribir en Supabase.
- **Polling Activo (Pagos):** En `StudentDashboard.tsx`, al comprar un curso, se inicia un bucle (máx. 15 intentos, 1 seg de espera) consultando `api.studentGetPayment` hasta que el estado cambie de `processing` a `completed` o `failed`.

### 3.2 Flujo de Pago (Kafka)

1. El estudiante hace clic en `"Comprar e Inscribirse"`.
2. El frontend hace `POST /api/student/courses/:id/pay` y recibe un objeto `Payment` con estado `pending`.
3. El BFF publica el evento en el tópico de Kafka.
4. Dos Consumers (con grupos distintos) procesan el pago de forma paralela/coordinada.
5. El frontend muestra un panel de `"Procesando pago..."` y consulta el estado cada segundo.
6. Al finalizar, se recarga la lista de cursos y el historial de pagos.

---

## 4. Stack Tecnológico

| Componente | Versión / Herramienta |
| :--- | :--- |
| **React** | 18+ |
| **TypeScript** | 5+ |
| **Vite** | Última estable |
| **Router** | `react-router-dom` |
| **Autenticación OIDC** | `react-oidc-context` + `oidc-client-ts` |
| **Estilos** | CSS plano (`index.css`) |
| **Deploy** | Vercel |

---

## 5. Estructura del Proyecto

```text
CloudFrontend/
├── .env.example              # Plantilla de variables de entorno
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.tsx              # AuthProvider + BrowserRouter
    ├── App.tsx               # Rutas protegidas por rol
    ├── auth.ts               # Configuración OIDC (Cognito + PKCE)
    ├── api.ts                # Cliente HTTP al BFF (inyecta JWT y secreto)
    ├── types.ts              # DTOs compartidos (Course, Task, Payment, etc.)
    ├── index.css             # Estilos base
    ├── components/
    │   ├── Layout.tsx        # Header con navegación por rol y logout
    │   └── RequireRole.tsx   # Guard de rutas basado en cognito:groups
    └── pages/
        ├── Home.tsx          # Perfil del usuario autenticado (/api/me)
        ├── AdminCourses.tsx  # CRUD de cursos + precios + pagos + reportes
        ├── TeacherCourses.tsx
        ├── TeacherCourseDetail.tsx
        └── StudentDashboard.tsx # Cursos, tareas, pasarela de pago y polling
```

---

## 6. Configuración y Ejecución Local

### 6.1 Requisitos Previos

- Node.js 20+ y npm 10+
- Un User Pool de Cognito configurado con Hosted UI, SPA sin `client_secret`, flujo Authorization Code + PKCE, grupos `Admin`, `Teacher`, `Student`.
- Un BFF desplegado detrás de AWS API Gateway con el header `X-Secret-Gateway`.

### 6.2 Variables de Entorno

Crea un archivo `.env` en la raíz:

```env
# ---------- Backend BFF ----------
VITE_API_BASE_URL="https://<api-gateway>.execute-api.us-east-1.amazonaws.com"
VITE_GATEWAY_SECRET="<tu-secreto-gateway>"

# ---------- Cognito (IDaaS) ----------
VITE_COGNITO_AUTHORITY="[https://cognito-idp.us-east-1.amazonaws.com/us-east-1_XXXXX](https://cognito-idp.us-east-1.amazonaws.com/us-east-1_XXXXX)"
VITE_COGNITO_CLIENT_ID="<client-id>"
VITE_COGNITO_REDIRECT_URI="http://localhost:5173/"
VITE_COGNITO_LOGOUT_URI="http://localhost:5173/"
VITE_COGNITO_HOSTED_UI_DOMAIN="<tu-dominio>.auth.us-east-1.amazoncognito.com"
```

### 6.3 Ejecución

```bash
git clone [https://github.com/gaboemi-duoc/cloudevaluacion-frontend.git](https://github.com/gaboemi-duoc/cloudevaluacion-frontend.git)
cd cloudevaluacion-frontend
npm install
cp .env.example .env # Editar con tus credenciales
npm run dev
```

Disponible en `http://localhost:5173/`.

---

## 7. Rutas y Vistas por Rol

| Ruta | Rol requerido | Componente | Descripción |
| :--- | :--- | :--- | :--- |
| `/` | Autenticado | `Home` | Muestra subject, email y roles del usuario (`/api/me`). |
| `/admin` | `Admin` | `AdminCourses` | CRUD de cursos, edición de precios, visualización de pagos (Kafka) y reportes. |
| `/teacher` | `Teacher` | `TeacherCourses` | Listado de cursos asignados al docente. |
| `/teacher/:id` | `Teacher` | `TeacherCourseDetail` | Detalle de curso: alumnos inscritos y creación de tareas. |
| `/student` | `Student` | `StudentDashboard` | Cursos inscritos, catálogo, tareas y flujo de pago (polling). |

El control de acceso se implementa combinando `RequireRole` (frontend), `Layout` (oculta links) y el BFF (`@PreAuthorize` con defensa en profundidad).

---

## 8. Autenticación (Authorization Code + PKCE)

La configuración OIDC está centralizada en `src/auth.ts`:

```ts
export const oidcConfig: AuthProviderProps = {
  authority,
  client_id: clientId,
  redirect_uri: redirectUri,
  post_logout_redirect_uri: logoutUri,
  response_type: "code",           // Authorization Code + PKCE
  scope: "openid email",
  automaticSilentRenew: true,      // Renueva el token en segundo plano
  userStore: new WebStorageStateStore({ store: window.localStorage }),
};
```

> **Importante:** Se usa `id_token` (no `access_token`) porque Cognito incluye el claim `email` en el `id_token`.

---

## 9. Mapa de Operaciones del BFF (`api.ts`)

Todas las peticiones inyectan `Authorization: Bearer <id_token>`, `x-secret-gateway` y `Content-Type: application/json`.

```ts
// Autenticación
api.me(token)                                 // GET  /api/me

// --- Admin ---
api.adminListCourses(token)                   // GET  /api/admin/courses
api.adminCreateCourse(token, body)            // POST /api/admin/courses       → 202
api.adminUpdateCoursePrice(token, id, price)  // PUT  /api/admin/courses/:id/price → 202
api.adminAssignTeacher(token, id, teacherId)  // PUT  /api/admin/courses/:id/teacher → 202
api.adminDeleteCourse(token, id)              // DELETE /api/admin/courses/:id → 202
api.adminEnrollStudent(token, id, studentId)  // POST /api/admin/courses/:id/enrollments → 202
api.adminListStudents(token, id)              // GET  /api/admin/courses/:id/students
api.adminGenerateReport(token)                // POST /api/admin/reports/generate → 202
api.adminListPayments(token)                  // GET  /api/admin/payments (Kafka stream)

// --- Teacher ---
api.teacherMyCourses(token)                   // GET  /api/teacher/courses
api.teacherStudents(token, id)                // GET  /api/teacher/courses/:id/students
api.teacherTasks(token, id)                   // GET  /api/teacher/courses/:id/tasks
api.teacherCreateTask(token, id, body)        // POST /api/teacher/courses/:id/tasks → 202
api.teacherEnrollStudent(token, id, studentId)// POST /api/teacher/courses/:id/enrollments → 202

// --- Student ---
api.studentMyCourses(token)                   // GET  /api/student/courses
api.studentAvailableCourses(token)            // GET  /api/student/courses/available
api.studentEnroll(token, id)                  // POST /api/student/courses/:id/enroll → 202
api.studentTasksOfCourse(token, id)           // GET  /api/student/courses/:id/tasks
api.studentAllTasks(token)                    // GET  /api/student/tasks

// --- Pagos (Kafka Flow) ---
api.studentPayForCourse(token, id)            // POST /api/student/courses/:id/pay
api.studentGetPayment(token, paymentId)       // GET  /api/student/payments/:paymentId (Polling)
api.studentMyPayments(token)                  // GET  /api/student/payments
```

---

## 10. Despliegue en Producción (Vercel)

- **Repositorio:** `gaboemi-duoc/cloudevaluacion-frontend`
- **Framework preset:** Vite
- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Variables de entorno:** Configuradas con los mismos nombres `VITE_*`.

### CORS en API Gateway

- **Access-Control-Allow-Origin:** `https://cloudfrontend-pi.vercel.app` (sin barra final)
- **Access-Control-Allow-Methods:** `GET, POST, PUT, DELETE, OPTIONS`
- **Access-Control-Allow-Headers:** `Authorization, Content-Type, X-Secret-Gateway`

---

## 11. Capas de Defensa en Seguridad

| Capa | Componente | Protege contra |
| :--- | :--- | :--- |
| **1** | Cognito Hosted UI + PKCE | Interceptación de códigos de autorización. |
| **2** | `react-oidc-context` | Tokens expirados (`automaticSilentRenew`). |
| **3** | `RequireRole` | Acceso visual a rutas no autorizadas. |
| **4** | `api.ts` | Inyección de JWT y secreto en cada request. |
| **5** | API Gateway + `X-Secret-Gateway` | Peticiones fuera del gateway. |
| **6** | BFF `@PreAuthorize` | Autorización real por rol (defensa en profundidad). |
| **7** | SNS Filter Policy / Kafka Auth | Enrutamiento de eventos solo a consumidores interesados. |

---

## 12. Recursos

- [React Documentation](https://react.dev/)
- [Vite Documentation](https://vitejs.dev/)
- [react-oidc-context](https://github.com/authts/react-oidc-context)
- [oidc-client-ts](https://github.com/authts/oidc-client-ts)
- [AWS Cognito Hosted UI](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-app-integration.html)
- [AWS SNS Developer Guide](https://docs.aws.amazon.com/sns/latest/dg/welcome.html)
- [AWS SQS Developer Guide](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/welcome.html)
- [Vercel Documentation](https://vercel.com/docs)

---

## Autor

**Gabriel Jeria**  
**Luciano Ortiz**

Asignatura: **DSY1107 Desarrollo Cloud Native**  
Evaluación Parcial N° 3 — 2026