"use strict";
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("Articles", "bookmarksCount", {
      type: Sequelize.INTEGER,
      allowNull: true,
      defaultValue: 0,
    });
  },
  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn("Articles", "bookmarksCount");
  },
};