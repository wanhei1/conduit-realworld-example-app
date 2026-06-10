const { Sequelize, DataTypes } = require("sequelize");
const defineArticle = require("../models/Article.js");
const sequelize = new Sequelize({ dialect: "postgres" });
const Article = defineArticle(sequelize, DataTypes);

describe("Article model: bookmarksCount field", () => {
  test("declares bookmarksCount attribute", () => {
    expect(Article.rawAttributes.bookmarksCount).toBeDefined();
    expect(Article.rawAttributes.bookmarksCount.type.key).toBe("INTEGER");
  });
});