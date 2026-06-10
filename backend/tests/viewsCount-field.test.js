"use strict";
const { Sequelize, DataTypes } = require("sequelize");
const defineArticle = require("../models/Article.js");
const sequelize = new Sequelize({ dialect: "postgres" });
const Article = defineArticle(sequelize, DataTypes);

describe("Article model: viewsCount field", () => {
  test("declares viewsCount attribute", () => {
    expect(Article.rawAttributes.viewsCount).toBeDefined();
    expect(Article.rawAttributes.viewsCount.type.key).toBe("INTEGER");
  });
});