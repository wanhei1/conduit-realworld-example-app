const { Sequelize, DataTypes } = require("sequelize");
const defineArticle = require("../models/Article.js");
const sequelize = new Sequelize({ dialect: "postgres" });
const Article = defineArticle(sequelize, DataTypes);

describe("Article model: sharesCount field", () => {
  test("declares sharesCount attribute", () => {
    expect(Article.rawAttributes.sharesCount).toBeDefined();
    expect(Article.rawAttributes.sharesCount.type.key).toBe("INTEGER");
  });
});
