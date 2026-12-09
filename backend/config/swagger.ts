import swaggerJsdoc from 'swagger-jsdoc';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Zenith — AI Time Management Coach API',
      version: '1.0.0',
      description:
        'RESTful MVC API built with Express, Mongoose (MongoDB), JWT Authentication, Zod validation, deterministic scheduling/analytics engines, and Gemini AI Coaching.',
    },
    servers: [
      {
        url: '/',
        description: 'Current origin (proxied via Vite in development)',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: ['./backend/routes/*.ts'],
};

export const swaggerSpec = swaggerJsdoc(options);
