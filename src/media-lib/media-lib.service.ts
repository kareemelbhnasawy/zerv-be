import { Injectable } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as path from 'path';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateMediaAssetDto } from 'src/dto/media-lib/create-asset.dto';
import { UpdateMediaAssetDto } from 'src/dto/media-lib/update-asset.dto';

@Injectable()
export class MediaLibService {
  private s3 = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });

  constructor(private prisma: PrismaService) {}

  async createAssetFile(dto: CreateMediaAssetDto, currentUser: any) {
    const { fileName, mimeType, size } = dto;
    const extension = path.extname(fileName);
    const assetFile = await this.prisma.assetFile.create({
      data: {
        fileName,
        fileExtension: extension,
        mimeType,
        size,
        ownerId: currentUser.id,
        ownerType: currentUser.role,
      },
    });
    const s3Key = `${assetFile.ownerType}/${assetFile.id}${extension}`;
    const command = new PutObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: s3Key,
      ContentType: mimeType,
    });

    const uploadUrl = await getSignedUrl(this.s3, command, { expiresIn: 3600 });

    return { assetFileId: assetFile.id, uploadUrl };
  }

  async updateAssetFile(
    assetFileId: string,
    dto: UpdateMediaAssetDto,
    currentUser: any,
  ) {
    const { fileName, mimeType, size } = dto;
    const extension = path.extname(fileName);
    const assetFile = await this.prisma.assetFile.findUnique({
      where: { id: assetFileId, ownerId: currentUser.id },
    });
    if (assetFile.fileExtension !== extension) {
      const s3Key = `${assetFile.ownerType}/${assetFile.id}${assetFile.fileExtension}`;
      const command = new DeleteObjectCommand({
        Bucket: process.env.AWS_BUCKET_NAME!,
        Key: s3Key,
      });
      this.s3.send(command);
    }
    this.prisma.assetFile.update({
      where: { id: assetFileId, ownerId: currentUser.id },
      data: {
        fileName,
        fileExtension: extension,
        mimeType,
        size,
      },
    });
    const s3Key = `${assetFile.ownerType}/${assetFile.id}${extension}`;

    const command = new PutObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: s3Key,
      ContentType: mimeType,
    });

    const uploadUrl = await getSignedUrl(this.s3, command, { expiresIn: 3600 });

    return { assetFileId: assetFile.id, uploadUrl };
  }

  async getMediaFiles(currentUser: any) {
    const files = await this.prisma.assetFile.findMany({
      where: { ownerId: currentUser.id },
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(
      files.map(async (file) => {
        const s3Key = `${file.ownerType}/${file.id}${file.fileExtension}`;
        const command = new GetObjectCommand({
          Bucket: process.env.AWS_BUCKET_NAME,
          Key: s3Key,
        });
        const uploadUrl = await getSignedUrl(this.s3, command, {
          expiresIn: 3600,
        });
        return { ...file, size: Number(file.size), uploadUrl };
      }),
    );
  }

  async getAssetFile(id: string) {
    if (!id) return null;
    const assetFile = await this.prisma.assetFile.findUnique({ where: { id } });
    if (!assetFile) return null;
    const s3Key = `${assetFile.ownerType}/${assetFile.id}${assetFile.fileExtension}`;
    const command = new GetObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: s3Key,
    });
    const signedUrl = await getSignedUrl(this.s3, command, { expiresIn: 3600 });
    return signedUrl;
  }

  async getSystemAssetPublicFile(
    id: string,
  ): Promise<{ buffer: Buffer; mimeType: string } | null> {
    if (!id) return null;

    const assetFile = await this.prisma.assetFile.findFirst({
      where: { id, ownerType: 'SYSTEM' },
    });
    if (!assetFile) return null;

    const s3Key = `${assetFile.ownerType}/${assetFile.id}${assetFile.fileExtension}`;
    const result = await this.s3.send(
      new GetObjectCommand({
        Bucket: process.env.AWS_BUCKET_NAME,
        Key: s3Key,
      }),
    );

    const body = result.Body as any;
    if (!body || typeof body.transformToByteArray !== 'function') {
      return null;
    }

    const bytes = await body.transformToByteArray();
    return {
      buffer: Buffer.from(bytes),
      mimeType: result.ContentType || assetFile.mimeType || 'application/octet-stream',
    };
  }

  async deleteAssetFile(assetFileId: string, currentUser: any) {
    const assetFile = await this.prisma.assetFile.delete({
      where: { id: assetFileId, ownerId: currentUser.id },
    });
    const s3Key = `${assetFile.ownerType}/${assetFile.id}${assetFile.fileExtension}`;
    const command = new DeleteObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME!,
      Key: s3Key,
    });
    this.s3.send(command);
  }
}
