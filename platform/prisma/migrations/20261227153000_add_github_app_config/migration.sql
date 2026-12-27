-- CreateTable
CREATE TABLE "GitHubAppConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "appId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "privateKey" TEXT NOT NULL,
    "webhookSecret" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GitHubAppConfig_pkey" PRIMARY KEY ("id")
);
