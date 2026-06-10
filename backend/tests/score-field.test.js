"use strict";

const { Sequelize, DataTypes } = require("sequelize");
const defineArticle = require("../models/Article.js");
const sequelize = new Sequelize({ dialect: "postgres" });
const Article = defineArticle(sequelize, DataTypes);

describe("Article model: score field", () => {
  test("declares score attribute", () => {
    expect(Article.rawAttributes.score).toBeDefined();
    expect(Article.rawAttributes.score.type.key).toBe("INTEGER");
  });
});