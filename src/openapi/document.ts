import { OpenAPIRegistry, OpenApiGeneratorV3 } from "@asteasolutions/zod-to-openapi";
import { z } from "../lib/zod.js";
import { registerSchema, loginSchema } from "../modules/auth/auth.schemas.js";

const registry = new OpenAPIRegistry();

// --- Schemas
const ErrorEnvelope = registry.register(
  "ErrorEnvelope",
  z.object({
    error: z.object({
      code: z.string(),
      message: z.string(),
      details: z.unknown().optional()
    }),
    requestId: z.string().optional()
  })
);

const RegisterRequest = registry.register("RegisterRequest", registerSchema);
const LoginRequest = registry.register("LoginRequest", loginSchema);

const UserPublic = registry.register(
  "UserPublic",
  z.object({
    id: z.string().uuid(),
    fullName: z.string(),
    birthDate: z.string().datetime(),
    email: z.string().email(),
    role: z.enum(["admin", "user"]),
    isActive: z.boolean(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime()
  })
);

// --- Helpers
const BearerAuthHeader = z.object({
  authorization: z.string().regex(/^Bearer\s.+$/)
});

const IdPathParam = z.object({
  id: z.string().uuid()
});

const ListQuery = z.object({
  take: z.coerce.number().int().min(1).max(100).optional().default(50),
  skip: z.coerce.number().int().min(0).optional().default(0)
});

function errorResponse(description: string) {
  return {
    description,
    content: { "application/json": { schema: ErrorEnvelope } }
  };
}

// --- Paths
registry.registerPath({
  method: "get",
  path: "/health",
  summary: "Health check",
  responses: {
    200: {
      description: "OK",
      content: {
        "application/json": {
          schema: z.object({ ok: z.boolean() })
        }
      }
    }
  }
});

registry.registerPath({
  method: "get",
  path: "/metrics",
  tags: ["Observability"],
  summary: "Prometheus metrics",
  responses: {
    200: {
      description: "OK",
      content: {
        "text/plain": {
          schema: z.string()
        }
      }
    }
  }
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/register",
  tags: ["Auth"],
  summary: "Регистрация пользователя",
  request: {
    body: {
      content: {
        "application/json": {
          schema: RegisterRequest
        }
      }
    }
  },
  responses: {
    201: {
      description: "Created",
      content: {
        "application/json": {
          schema: z.object({ user: UserPublic })
        }
      }
    },
    400: errorResponse("Validation error"),
    409: errorResponse("Conflict")
  }
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/login",
  tags: ["Auth"],
  summary: "Авторизация пользователя (JWT)",
  request: {
    body: {
      content: {
        "application/json": {
          schema: LoginRequest
        }
      }
    }
  },
  responses: {
    200: {
      description: "OK",
      content: {
        "application/json": {
          schema: z.object({
            accessToken: z.string(),
            refreshToken: z.string(),
            refreshTokenExpiresAt: z.string().datetime()
          })
        }
      }
    },
    400: errorResponse("Validation error"),
    401: errorResponse("Invalid credentials"),
    403: errorResponse("User blocked")
  }
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/refresh",
  tags: ["Auth"],
  summary: "Обновить access token (refresh token rotation)",
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({ refreshToken: z.string().min(20) })
        }
      }
    }
  },
  responses: {
    200: {
      description: "OK",
      content: {
        "application/json": {
          schema: z.object({ accessToken: z.string(), refreshToken: z.string() })
        }
      }
    },
    400: errorResponse("Validation error"),
    401: errorResponse("Unauthorized"),
    403: errorResponse("User blocked")
  }
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/logout",
  tags: ["Auth"],
  summary: "Logout (revoke refresh token)",
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({ refreshToken: z.string().min(20) })
        }
      }
    }
  },
  responses: {
    204: { description: "No Content" },
    400: errorResponse("Validation error")
  }
});

registry.registerPath({
  method: "get",
  path: "/api/v1/users",
  tags: ["Users"],
  summary: "Список пользователей (только admin)",
  request: {
    headers: BearerAuthHeader,
    query: ListQuery
  },
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "OK",
      content: {
        "application/json": {
          schema: z.object({ users: z.array(UserPublic) })
        }
      }
    },
    401: errorResponse("Unauthorized"),
    403: errorResponse("Forbidden")
  }
});

registry.registerPath({
  method: "get",
  path: "/api/v1/users/{id}",
  tags: ["Users"],
  summary: "Получить пользователя по ID (admin или self)",
  request: {
    headers: BearerAuthHeader,
    params: IdPathParam
  },
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "OK",
      content: {
        "application/json": {
          schema: z.object({ user: UserPublic })
        }
      }
    },
    401: errorResponse("Unauthorized"),
    403: errorResponse("Forbidden"),
    404: errorResponse("Not found")
  }
});

registry.registerPath({
  method: "post",
  path: "/api/v1/users/{id}/block",
  tags: ["Users"],
  summary: "Заблокировать пользователя (admin или self)",
  request: {
    headers: BearerAuthHeader,
    params: IdPathParam
  },
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "OK",
      content: {
        "application/json": {
          schema: z.object({ user: UserPublic })
        }
      }
    },
    401: errorResponse("Unauthorized"),
    403: errorResponse("Forbidden"),
    404: errorResponse("Not found")
  }
});

registry.registerPath({
  method: "post",
  path: "/api/v1/users/{id}/unblock",
  tags: ["Users"],
  summary: "Разблокировать пользователя (admin или self)",
  request: {
    headers: BearerAuthHeader,
    params: IdPathParam
  },
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "OK",
      content: {
        "application/json": {
          schema: z.object({ user: UserPublic })
        }
      }
    },
    401: errorResponse("Unauthorized"),
    403: errorResponse("Forbidden"),
    404: errorResponse("Not found")
  }
});

registry.registerPath({
  method: "patch",
  path: "/api/v1/users/{id}",
  tags: ["Users"],
  summary: "Изменить статус пользователя (admin или self)",
  request: {
    headers: BearerAuthHeader,
    params: IdPathParam,
    body: {
      content: {
        "application/json": {
          schema: z.object({ isActive: z.boolean() })
        }
      }
    }
  },
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "OK",
      content: {
        "application/json": {
          schema: z.object({ user: UserPublic })
        }
      }
    },
    400: errorResponse("Validation error"),
    401: errorResponse("Unauthorized"),
    403: errorResponse("Forbidden"),
    404: errorResponse("Not found")
  }
});

registry.registerPath({
  method: "post",
  path: "/api/v1/users/{id}/change-password",
  tags: ["Users"],
  summary: "Сменить пароль (admin или self; self должен передать currentPassword)",
  request: {
    headers: BearerAuthHeader,
    params: IdPathParam,
    body: {
      content: {
        "application/json": {
          schema: z.object({
            currentPassword: z.string().min(1).max(200).optional(),
            newPassword: z.string().min(10).max(200)
          })
        }
      }
    }
  },
  security: [{ bearerAuth: [] }],
  responses: {
    204: { description: "No Content" },
    400: errorResponse("Validation error"),
    401: errorResponse("Unauthorized"),
    403: errorResponse("Forbidden"),
    404: errorResponse("Not found")
  }
});

export function buildOpenApiDocument() {
  const generator = new OpenApiGeneratorV3(registry.definitions);
  const doc = generator.generateDocument({
    openapi: "3.0.3",
    info: {
      title: "User Service API",
      version: "1.0.0",
      description: "Сервис работы с пользователями (ТЗ_Node.js.docx)"
    },
    servers: [{ url: "http://localhost:3000" }]
  });

  doc.components ??= {};
  doc.components.securitySchemes ??= {};
  doc.components.securitySchemes.bearerAuth = {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT"
  };

  doc.tags ??= [];
  if (!doc.tags.find((t) => t.name === "Auth")) doc.tags.push({ name: "Auth" });
  if (!doc.tags.find((t) => t.name === "Users")) doc.tags.push({ name: "Users" });
  if (!doc.tags.find((t) => t.name === "Observability")) doc.tags.push({ name: "Observability" });

  return doc;
}

