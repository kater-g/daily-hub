import { Controller, Get, Query, Req } from "@nestjs/common";
import { only, success } from "../common/api.js";
import type { ApiRequest, Fields } from "../common/api.js";
import { HoroscopeService } from "./horoscope.service.js";

@Controller("horoscope")
export class HoroscopeController {
  constructor(private readonly horoscope: HoroscopeService) {}

  @Get()
  async get(@Query() query: Fields, @Req() request: ApiRequest) {
    only(query, ["sign", "date"]);
    const result = await this.horoscope.get(query.sign, query.date);
    return success(request, result.data, result.meta);
  }
}
