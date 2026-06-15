"use strict";
const { Sequelize, DataTypes } = require("sequelize");
const defineArticle = require("../models/Article.js");
const sequelize = new Sequelize({ dialect: "postgres" });
const Article = defineArticle(sequelize, DataTypes);
describe("Article model: likesCount field", () => {
  test("declares likesCount attribute", () => {
    expect(Article.rawAttributes.likesCount).toBeDefined();
    expect(Article.rawAttributes.likesCount.type.key).toBe("INTEGER");
  });
});