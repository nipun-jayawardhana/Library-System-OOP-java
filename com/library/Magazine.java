package com.library;

/**
 * Concrete class representing a Magazine.
 * Demonstrates Inheritance (extends LibraryItem) and Polymorphism (overrides getDetails).
 */
public class Magazine extends LibraryItem {
    private final int issueNumber;
    private final String publicationDate;

    /**
     * Constructs a Magazine item.
     *
     * @param itemId          Unique item ID.
     * @param title           Title of the magazine.
     * @param publisher       Publisher of the magazine.
     * @param issueNumber     Issue identifier number.
     * @param publicationDate Release month/year or date.
     */
    public Magazine(String itemId, String title, String publisher, int issueNumber, String publicationDate) {
        super(itemId, title, publisher);
        this.issueNumber = issueNumber;
        this.publicationDate = publicationDate;
    }

    public int getIssueNumber() {
        return issueNumber;
    }

    public String getPublicationDate() {
        return publicationDate;
    }

    @Override
    public String getDetails() {
        return String.format("Type: Magazine | ID: %s | Title: %s | Publisher: %s | Issue: %d | Date: %s | Status: %s",
                getItemId(), getTitle(), getCreator(), issueNumber, publicationDate, isBorrowed() ? "Borrowed" : "Available");
    }
}
