package com.library;

/**
 * Abstract class representing a generic library item.
 * Demonstrates the OOP principles of Abstraction and Encapsulation.
 */
public abstract class LibraryItem {
    private final String itemId;
    private final String title;
    private final String creator; // Author, publisher, or artist
    private boolean isBorrowed;

    /**
     * Constructs a LibraryItem.
     *
     * @param itemId  Unique identifier for the item.
     * @param title   Title of the item.
     * @param creator Author or creator of the item.
     */
    protected LibraryItem(String itemId, String title, String creator) {
        this.itemId = itemId;
        this.title = title;
        this.creator = creator;
        this.isBorrowed = false;
    }

    // Getters and Setters (Encapsulation)

    public String getItemId() {
        return itemId;
    }

    public String getTitle() {
        return title;
    }

    public String getCreator() {
        return creator;
    }

    public boolean isBorrowed() {
        return isBorrowed;
    }

    /**
     * Borrows the item if it's available.
     * @return true if borrowing was successful, false otherwise.
     */
    public boolean borrowItem() {
        if (!isBorrowed) {
            isBorrowed = true;
            return true;
        }
        return false;
    }

    /**
     * Returns the item to the library.
     * @return true if the item was borrowed and is now returned.
     */
    public boolean returnItem() {
        if (isBorrowed) {
            isBorrowed = false;
            return true;
        }
        return false;
    }

    /**
     * Returns details of the item. To be implemented by subclasses (Polymorphism).
     * @return Formatted string containing item specific details.
     */
    public abstract String getDetails();

    @Override
    public String toString() {
        return String.format("[%s] %s by %s (%s)", 
                itemId, title, creator, isBorrowed ? "Borrowed" : "Available");
    }
}
