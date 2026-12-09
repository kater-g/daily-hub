import { Controller, Get, Query, Req } from "@nestjs/common";
import { only, success } from "../common/api.js";
import type { ApiRequest, Fields } from "../common/api.js";
import { NewsService } from "./news.service.js";

@Controller("news")
export class NewsController {
  constructor(private readonly news: NewsService) {}

  @Get("categories")
  categories(@Query() query: Fields, @Req() request: ApiRequest) {
    only(query, []);
    return success(
      request,
      { categories: this.news.categories },
      { catalogVersion: "1" },
    );
  }

  @Get()
  async list(@Query() query: Fields, @Req() request: ApiRequest) {
    only(query, ["categories"]);
    const result = await this.news.list(query.categories);
    return success(request, result.data, result.meta);
  }
}
