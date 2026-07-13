package com.library;

/**
 * Concrete class representing a Book.
 * Demonstrates Inheritance (extends LibraryItem) and Polymorphism (overrides getDetails).
 */
public class Book extends LibraryItem {
    private final String isbn;
    private final int pageCount;

    /**
     * Constructs a Book item.
     *
     * @param itemId    Unique item ID.
     * @param title     Title of the book.
     * @param author    Author of the book.
     * @param isbn      International Standard Book Number.
     * @param pageCount Number of pages.
     */
    public Book(String itemId, String title, String author, String isbn, int pageCount) {
        super(itemId, title, author);
        this.isbn = isbn;
        this.pageCount = pageCount;
    }

    public String getIsbn() {
        return isbn;
    }

    public int getPageCount() {
        return pageCount;
    }

    @Override
    public String getDetails() {
        return String.format("Type: Book | ID: %s | Title: %s | Author: %s | ISBN: %s | Pages: %d | Status: %s",
                getItemId(), getTitle(), getCreator(), isbn, pageCount, isBorrowed() ? "Borrowed" : "Available");
    }
}
