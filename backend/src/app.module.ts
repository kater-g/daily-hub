import { Module } from "@nestjs/common";
import { NewsController } from "./news/news.controller.js";
import { NewsService } from "./news/news.service.js";
import { TranslationsController } from "./translations/translations.controller.js";
import { TranslationsService } from "./translations/translations.service.js";
import { HoroscopeController } from "./horoscope/horoscope.controller.js";
import { HoroscopeService } from "./horoscope/horoscope.service.js";

@Module({
  controllers: [NewsController, TranslationsController, HoroscopeController],
  providers: [NewsService, TranslationsService, HoroscopeService],
})
export class AppModule {}
