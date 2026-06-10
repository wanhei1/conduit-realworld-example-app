const { Sequelize, DataTypes } = require("sequelize");
const defineArticle = require("../models/Article.js");
const sequelize = new Sequelize({ dialect: "postgres" });
const Article = defineArticle(sequelize, DataTypes);
describe("Article model: wordCount field", () => {
  test("declares wordCount attribute", () => {
    expect(Article.rawAttributes.wordCount).toBeDefined();
    expect(Article.rawAttributes.wordCount.type.key).toBe("INTEGER");
  });
});