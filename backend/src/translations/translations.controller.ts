import { Body, Controller, Headers, HttpCode, Post, Req } from "@nestjs/common";
import { ApiError, success } from "../common/api.js";
import type { ApiRequest } from "../common/api.js";
import { TranslationsService } from "./translations.service.js";

@Controller("translations")
export class TranslationsController {
  constructor(private readonly translations: TranslationsService) {}

  @Post()
  @HttpCode(200)
  async translate(
    @Body() body: unknown,
    @Headers("content-type") contentType: string | undefined,
    @Req() request: ApiRequest,
  ) {
    if (
      contentType?.split(";")[0].trim().toLowerCase() !== "application/json"
    ) {
      throw new ApiError(
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        "Ожидается Content-Type: application/json.",
      );
    }
    const result = await this.translations.translate(body);
    return success(request, result.data, result.meta);
  }
}
